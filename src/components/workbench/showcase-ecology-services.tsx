"use client";
import {submitDemoReview,useDemoReview,simulateDemoReviewDecision,readDemoReview,readDemoReviewHistory,withDemoReviewLock,type DemoReview} from "./admin-demo-review";
import {makeDemoProviderQuote,readDemoProviderPrice,providerPricingChanged,providerQuotePrefix} from "./provider-demo-pricing";
import {quoteProviderOrder,type CommerceOrder} from "@/lib/workbench/provider-commerce";
import {parseDemoCny} from "./provider-demo-pricing";
import {DemoAftercarePanel} from "./provider-demo-aftercare-panel";
import {readAftercare,readAftercareOrder,caseOpen,aftercareChanged,aftercareKey} from "./provider-demo-aftercare";
import {orderAmounts} from "@/lib/workbench/provider-commerce";
import {readDemoPurchases,reconcileDemoPurchases,commitDemoEcologyWalletPayment,useDemoPurchases} from "./showcase-purchases";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BadgeCheck, Building2, CheckCircle2, ClipboardCheck, Clock3, Search, X } from "lucide-react";
import styles from "./showcase-ecology-services.module.css";

type Service = {
  id: string; name: string; category: "公司注册" | "商标注册"; description: string;
  points: readonly string[]; color: string; providerNote: string; Icon: typeof Building2; finalCents?:number;offerRevision?:number;
};
const services: Service[] = [
  { id: "shuomi-cn-company", name: "中国公司注册", category: "公司注册", description: "中国企业设立资料准备及注册申请办理支持。", points: ["注册方案咨询", "申请资料指导", "办理进度跟进"], color: "#4fd1bd", providerNote: "适用于中国公司注册；具体城市、主体条件及包含费用由硕米确认。", Icon: Building2, finalCents:50000 },
  { id: "shuomi-us-company", name: "美国公司注册", category: "公司注册", description: "美国企业设立资料准备及注册申请办理支持。", points: ["注册方案咨询", "申请资料指导", "办理进度跟进"], color: "#62a9ff", providerNote: "适用于美国公司注册；具体州、主体条件及包含费用由硕米确认。", Icon: Building2, finalCents:80000 },
  { id: "shuomi-cn-trademark", name: "中国商标注册", category: "商标注册", description: "中国商标申请准备及注册办理支持。", points: ["注册前查询", "申请材料整理", "注册进度跟进"], color: "#ad8aff", providerNote: "适用于中国商标注册；申请类别、数量及包含费用由硕米确认。", Icon: BadgeCheck, finalCents:60000 },
];

type PlatformServiceProcurement={id:string;saleId:string;serviceId:string;supplierCents:number;createdAt:string;status:"待接单"|"服务中"|"待硕米审核"|"待用户验收"|"已完成";assignee?:{organizationId:string;memberId:string;offerId:string};dispatchHistory?:{id:string;mode:"reserved"|"paused"|"pool";at:string;note:string;fingerprint:string;target?:{organizationId:string;memberId:string;providerId:string;qualificationId:string}}[];claimedAt?:string;submittedAt?:string;reviewedAt?:string;completedAt?:string;workflowVersion?:1;refundReconfirmations?:{fingerprint:string;at:string;note:string}[];costClosures?:{fingerprint:string;at:string;note:string;netSupplierCents:number}[];materials?:{at:string;scope:string};deliveries?:{id:string;summary:string;at:string;status:"待审核"|"已退回"|"已通过";reviewNote?:string;reviewedAt?:string}[]};
type ServiceRecord = {
  id: string; service: string; status: "服务中" | "待确认" | "待验收" | "已完成" | "待支付";
  progress: string; updated: string; action: string; next: string; detail?: string; contact?: string; region?: string; serviceId?:string;
  procurement?:PlatformServiceProcurement;
  commerce?:CommerceOrder & {payment?:{id:string;at:string;amountCents:number;demo:true;method?:"wallet"|"alipay"|"wechat"};deliveredAt?:string;acceptedAt?:string};
};
const records: ServiceRecord[] = [
  { id: "SV-20260801", service: "公司注册", status: "服务中", progress: "登记资料审核中", updated: "2026-08-06 10:30", action: "查看进度", next: "等待服务方完成登记资料审核，必要时补充资料。" },
  { id: "SV-20260726", service: "商标注册", status: "待确认", progress: "商标申请资料待核对", updated: "2026-08-05 09:15", action: "核对信息", next: "核对商标名称、注册类别和申请人信息后再确认。" },
  { id: "SV-20260718", service: "店铺开通服务", status: "待验收", progress: "店铺开通成果待验收", updated: "2026-08-04 16:40", action: "查看交付", next: "核对店铺权限、开通结果及交付资料，确认是否符合约定。" },
  { id: "SV-20260601", service: "店铺代运营", status: "已完成", progress: "本期运营成果已交付", updated: "2026-08-20 14:20", action: "查看成果", next: "可查看本期演示成果说明；真实交付资料须由服务方提供。" },
];

// V7 scoped request storage; never assign old unscoped records to a tenant.
const ecoOrdersKey=(org:string,member:string)=>"shuomi:eco-demo-requests-v2:"+encodeURIComponent(org)+":"+encodeURIComponent(member);
export const ecologyOrdersChanged="shuomi:ecology-orders-changed";
function readScopedEcoOrders(org:string,member:string):ServiceRecord[]{
 const value=readDemo<unknown>(ecoOrdersKey(org,member),[]);
 return Array.isArray(value)?value.filter((r):r is ServiceRecord=>Boolean(r&&typeof r.id==="string"&&typeof r.service==="string"&&stages.includes(r.status)&&typeof r.updated==="string")):[];
}
export function readEcologyOrderMonitor(org:string,member:string){
 return readScopedEcoOrders(org,member).map(r=>({id:r.id,status:r.status,updated:r.updated,service:r.service,...(validDemoPayment(r)&&r.commerce?{purchaseId:"PO-"+r.id,supplierCents:r.commerce.price.supplierCents,saleCents:r.commerce.price.customerCents}: {})}));
}
const ECO_JOIN_KEY="shuomi:eco-demo-provider-v1";
const scopeKey=(key:string,org:string,member:string)=>key+":"+encodeURIComponent(org)+":"+encodeURIComponent(member);
export const ecologyProviderChanged="shuomi:ecology-catalog-changed";
export const ecologyRequestChanged=ecologyOrdersChanged;
const stages:ServiceRecord["status"][]=["待确认","服务中","待验收","已完成","待支付"];
const stageLabel=(status:ServiceRecord["status"])=>status==="待支付"?"等待模拟支付":status==="待确认"?"等待确认需求":status==="服务中"?"正在办理服务":status==="待验收"?"交付成果待验收":"服务已完成";
function readDemo<T>(key:string,fallback:T):T{if(typeof window==="undefined")return fallback;try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback}catch{return fallback}}
type RequestDraft={region:string;details:string;contactName:string;contactWay:string};
type JoinDraft={company:string;contact:string;category:string;region:string;description:string};
type JoinStatus="待审核"|"待补充资料"|"审核通过"|"已签署"|"服务待审核"|"已入驻";
type JoinRecord=JoinDraft&{id:string;bridgeReviewId?:string;status:JoinStatus;subjectType?:string;subjectVerified?:boolean;documents?:string[];reviewNote?:string;agreementAt?:string;offerRevision?:string;offer?:{name:string;price:string;duration:string;description:string}};
function readScopedJoin(org:string,member:string):JoinRecord|null{
 const saved=readDemo<JoinRecord|null>(scopeKey(ECO_JOIN_KEY,org,member),null);
 if(saved)return saved;
 // Only migrate an old unscoped record if the V5 bridge proves its owner.
 const legacy=readDemo<JoinRecord|null>(ECO_JOIN_KEY,null);
 return legacy?.bridgeReviewId&&readDemoReview("providerReview",org,member,legacy.bridgeReviewId)?legacy:null;
}
export function readApprovedEcologyProvider(org:string,member:string){
 const row=readScopedJoin(org,member);
 if(!row||row.status!=="已入驻"||!row.subjectVerified||!row.agreementAt||!row.bridgeReviewId||
 readDemoReview("providerReview",org,member,row.bridgeReviewId)?.status!=="已通过")return null;
 return {id:row.id,name:row.offer?.name??"",price:row.offer?.price??"",description:row.offer?.description??"",duration:row.offer?.duration??"",hasLegacyOffer:!!row.offer,applicationId:row.bridgeReviewId,quoteItemId:row.id+":"+(row.offerRevision||"legacy")};
}
/** Seed exactly one explicitly simulated approved provider for the existing apparel-demo account.
 * Caller checks paid apparel lineage; do not overwrite any existing onboarding application,
 * provider offer, pricing decision, orders or real credentials. This is not production approval.
 */
export async function seedExistingApparelEcologyDemo(org:string,member:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined"||!navigator.locks?.request)return false;
 return withDemoReviewLock(()=>{
  const joinKey=scopeKey(ECO_JOIN_KEY,org,member),applicationId="DEMO-APPAREL-ECOLOGY-20261205",id="JOIN-DEMO-APPAREL-ECOLOGY",revision="DEMO-V1";
  if(localStorage.getItem(joinKey)!==null||readScopedJoin(org,member)||readDemoReviewHistory("providerReview",org,member).length)return false;
  const reviewKey="shuomi:admin-review-demo-v1:providerReview:"+encodeURIComponent(applicationId);
  const now="2026-12-05T00:00:00.000Z";
  const offer={name:"SHEIN 店铺运营诊断",price:"¥ 300 / 次",duration:"3 天",description:"基于店铺经营数据提供运营问题诊断、商品优化建议及改进清单；仅演示服务。"};
  const quote=makeDemoProviderQuote(org,member,"ecology",applicationId,id+":"+revision,offer.price);
  if(!quote)return false;
  const quoteKey=providerQuotePrefix+quote.id,decisionKey="shuomi:provider-pricing-demo-v1:decision:"+quote.id;
  if([reviewKey,quoteKey,decisionKey].some(k=>localStorage.getItem(k)!==null))return false;
  const review:DemoReview={schema:1,section:"providerReview",id:applicationId,organizationId:org,memberId:member,status:"已通过",createdAt:now,updatedAt:now,reviewNote:"既有服装供货账号的生态服务入驻演示；主体与服务模拟审核通过，非正式认证。"};
  const record:JoinRecord={id,bridgeReviewId:applicationId,status:"已入驻",company:"当前管理员演示企业",contact:"仅演示，不提供真实联系方式",category:"店铺服务",region:"美国站",description:"跨境电商运营诊断演示",subjectType:"企业",subjectVerified:true,documents:[],reviewNote:review.reviewNote,agreementAt:now,offerRevision:revision,offer};
  const decision={schema:1,quoteId:quote.id,supplierUnitCents:quote.supplierUnitCents,currency:"CNY",rule:{id:"DEMO-APPAREL-ECOLOGY-MARKUP",version:"DEMO-V1",mode:"percent",basisPoints:2000,fixedCents:0,fixedBasis:"unit"},customerCents:36000};
  const inserted:string[]=[];
  try{
   for(const [key,value] of [[reviewKey,review],[quoteKey,quote],[decisionKey,decision],[joinKey,record]] as const){localStorage.setItem(key,JSON.stringify(value));inserted.push(key)}
   if(!readApprovedEcologyProvider(org,member)||readDemoProviderPrice(quote)?.customerCents!==36000)throw Error("演示服务审核或核价不一致");
  }catch{for(const key of inserted)localStorage.removeItem(key);return false}
  window.dispatchEvent(new Event("shuomi:admin-review-demo-changed"));
  window.dispatchEvent(new Event(providerPricingChanged));window.dispatchEvent(new Event(ecologyProviderChanged));
  return true;
 });
}
// One scoped source record, with a serialized write for payment and fulfillment.
// Browser-local demonstration only. No production buyer/provider authorization.
function ecoLocked<T>(org:string,member:string,operation:()=>T):Promise<T>{
 if(!navigator.locks?.request)return Promise.reject(Error("当前浏览器不支持安全的演示订单写入"));
 return navigator.locks.request(ecoOrdersKey(org,member)+":write",operation);
}

export type EcologyCategory="企业服务"|"店铺服务";
export const ecologyExpansionKey="shuomi:demo-ecology-expansion-v1:SM-ENT-000001:admin";
type CategoryApplication={id:string;providerId:string;kind:"category";category:EcologyCategory;reason:string;status:"待审核"|"已通过"|"已驳回";createdAt:string;note?:string};
type ServiceVersion={id:string;providerId:string;kind:"offer";serviceId:string;revision:number;baseRevision:number;category:EcologyCategory;name:string;description:string;duration:string;supplierCents:number;reason:string;status:"待审核"|"待核价发布"|"已发布"|"已驳回";createdAt:string;note?:string;basisPoints?:number;customerCents?:number;publishedAt?:string};
type Expansion=CategoryApplication|ServiceVersion;
const expansionScoped=(org:string,member:string)=>org==="SM-ENT-000001"&&member==="admin"&&typeof window!=="undefined";
const categoryValid=(c:unknown):c is EcologyCategory=>c==="企业服务"||c==="店铺服务";
const priceForVersion=(v:ServiceVersion)=>quoteProviderOrder({kind:"ecology",providerId:"SM-ENT-000001",itemId:v.serviceId+":"+v.revision,currency:"CNY",quantity:1,supplierUnitCents:v.supplierCents,rules:{item:{id:"ECO-DEMO-EXPANSION:"+v.serviceId,version:"V"+v.revision,mode:"percent",basisPoints:v.basisPoints!,fixedCents:0,fixedBasis:"unit"}}});
function expansionRows():Expansion[]{
 const rows=JSON.parse(localStorage.getItem(ecologyExpansionKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&typeof r.providerId==="string"&&categoryValid(r.category)&&typeof r.reason==="string"&&r.reason.trim()&&r.reason.length<=500&&typeof r.createdAt==="string"&&(r.kind==="category"?["待审核","已通过","已驳回"].includes(r.status):r.kind==="offer"&&typeof r.serviceId==="string"&&Number.isSafeInteger(r.revision)&&r.revision>=1&&Number.isSafeInteger(r.baseRevision)&&r.baseRevision>=0&&r.baseRevision<r.revision&&typeof r.name==="string"&&r.name.trim()&&r.name.length<=120&&typeof r.description==="string"&&r.description.trim()&&r.description.length<=1000&&typeof r.duration==="string"&&r.duration.trim()&&r.duration.length<=100&&Number.isSafeInteger(r.supplierCents)&&r.supplierCents>0&&r.supplierCents<=100000000&&["待审核","待核价发布","已发布","已驳回"].includes(r.status)&&(r.status!=="已发布"||Number.isSafeInteger(r.basisPoints)&&r.basisPoints>=0&&r.basisPoints<=1000000&&r.customerCents===priceForVersion(r).customerCents&&typeof r.publishedAt==="string"))))throw Error("生态服务扩展记录异常");
 return rows;
}
export function readEcologyExpansion(org:string,member:string):Expansion[]{
 if(!expansionScoped(org,member))return [];
 const provider=readApprovedEcologyProvider(org,member);if(!provider)return [];
 try{return expansionRows().filter(r=>r.providerId===provider.id)}catch{return []}
}
export function approvedEcologyCategories(org:string,member:string):EcologyCategory[]{
 const p=readApprovedEcologyProvider(org,member),join=readScopedJoin(org,member);
 if(!p||!join||!expansionScoped(org,member))return [];
 const base:EcologyCategory=join.category==="店铺服务"?"店铺服务":"企业服务";
 return [...new Set([base,...readEcologyExpansion(org,member).filter((r):r is CategoryApplication=>r.kind==="category"&&r.status==="已通过").map(r=>r.category)])];
}
type ApprovedEcologyOffer=Omit<NonNullable<ReturnType<typeof readApprovedEcologyProvider>>,"hasLegacyOffer">&{category:EcologyCategory;revision:number;version?:ServiceVersion};
export function readApprovedEcologyOffers(org:string,member:string):ApprovedEcologyOffer[]{
 const p=readApprovedEcologyProvider(org,member),join=readScopedJoin(org,member);if(!p||!join)return [];
 const base:ApprovedEcologyOffer={...p,category:join.category==="店铺服务"?"店铺服务":"企业服务",revision:1};
 if(!expansionScoped(org,member))return p.hasLegacyOffer?[base]:[];
 const rows=readEcologyExpansion(org,member),categories=approvedEcologyCategories(org,member),byId=new Map<string,ApprovedEcologyOffer>(p.hasLegacyOffer?[[base.id,base]]:[]);
 for(const r of rows){
  if(r.kind!=="offer"||r.status!=="已发布"||!categories.includes(r.category))continue;
  const previous=byId.get(r.serviceId);if(previous&&previous.revision>=r.revision)continue;
  byId.set(r.serviceId,{id:r.serviceId,name:r.name,price:"¥ "+(r.supplierCents/100).toFixed(2)+" / 次",description:r.description,duration:r.duration,applicationId:r.id,quoteItemId:r.serviceId+":"+r.revision,category:r.category,revision:r.revision,version:r});
 }
 return [...byId.values()];
}
export function readEcologyOfferPrice(org:string,member:string,offer:ApprovedEcologyOffer){
 return offer.version?priceForVersion(offer.version):readDemoProviderPrice(makeDemoProviderQuote(org,member,"ecology",offer.applicationId,offer.quoteItemId,offer.price));
}
export async function submitEcologyCategory(org:string,member:string,category:EcologyCategory,reason:string){
 if(!expansionScoped(org,member)||!categoryValid(category)||!reason.trim()||reason.trim().length>500)throw Error("请填写有效类别及申请说明");
 return ecoLocked(org,member,()=>{
  const p=readApprovedEcologyProvider(org,member);if(!p)throw Error("请先完成服务商入驻");
  const rows=expansionRows();
  if(approvedEcologyCategories(org,member).includes(category)||rows.some(r=>r.kind==="category"&&r.providerId===p.id&&r.category===category&&r.status==="待审核"))throw Error("类别已开通或正在审核");
  const row:CategoryApplication={id:"ECO-CATEGORY-"+crypto.randomUUID(),providerId:p.id,kind:"category",category,reason:reason.trim(),status:"待审核",createdAt:new Date().toISOString()};
  localStorage.setItem(ecologyExpansionKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(ecologyProviderChanged));return row;
 });
}
export async function submitEcologyOffer(org:string,member:string,category:EcologyCategory,name:string,price:string,duration:string,description:string,reason:string,serviceId?:string,expectedRevision?:number){
 const cents=parseDemoCny(price);name=name.trim();duration=duration.trim();description=description.trim();reason=reason.trim();
 if(!expansionScoped(org,member)||!categoryValid(category)||!name||name.length>120||cents===null||!duration||duration.length>100||!description||description.length>1000||!reason||reason.length>500)throw Error("请完整填写名称、供货价、周期、服务说明及申请原因");
 return ecoLocked(org,member,()=>{
  const p=readApprovedEcologyProvider(org,member);if(!p)throw Error("请先完成服务商入驻");
  if(!approvedEcologyCategories(org,member).includes(category))throw Error("服务类别尚未审核通过");
  const rows=expansionRows(),current=serviceId?readApprovedEcologyOffers(org,member).find(o=>o.id===serviceId):undefined;
  if(serviceId&&(!current||current.revision!==expectedRevision||current.category!==category))throw Error("服务生效版本已变化，请重新打开");
  const id=serviceId||"ECO-OFFER-"+crypto.randomUUID(),history=rows.filter((r):r is ServiceVersion=>r.kind==="offer"&&r.providerId===p.id&&r.serviceId===id);
  if(history.some(r=>r.status==="待审核"||r.status==="待核价发布"))throw Error("该服务已有待审核申请");
  if(current&&current.name===name&&parseDemoCny(current.price)===cents&&current.duration===duration&&current.description===description)throw Error("服务资料没有变化");
  const row:ServiceVersion={id:"ECO-VERSION-"+crypto.randomUUID(),providerId:p.id,kind:"offer",serviceId:id,revision:Math.max(current?.revision??0,...history.map(r=>r.revision))+1,baseRevision:current?.revision??0,category,name,description,duration,supplierCents:cents,reason,status:"待审核",createdAt:new Date().toISOString()};
  localStorage.setItem(ecologyExpansionKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(ecologyProviderChanged));return row;
 });
}

// Platform catalog qualifications are independent of historical supplier offers.
export const ecologyQualificationKey="shuomi:ecology-qualification-demo-v1:SM-ENT-000001:admin";
export type EcologyQualification={id:string;providerId:string;serviceId:string;supplierCents:number;capability:string;createdAt:string;status:"待审核"|"待确认结算价"|"可接单"|"已暂停"|"已驳回";reviewNote?:string;confirmedAt?:string};
export function readEcologySupplyCatalog(){
 const config=readDemo<{schema:number;items:Record<string,{supplierCents:number}>}|null>("shuomi:ecology-platform-service-terms-demo-v2",null);
 return services.flatMap(s=>{const cents=config?.items?.[s.id]?.supplierCents??35000;return Number.isSafeInteger(cents)&&cents>0?[{id:s.id,name:s.name,category:s.category,supplierCents:cents,description:s.description}]:[]});
}
function qualificationRows():EcologyQualification[]{
 const rows=JSON.parse(localStorage.getItem(ecologyQualificationKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&typeof r.providerId==="string"&&services.some(s=>s.id===r.serviceId)&&Number.isSafeInteger(r.supplierCents)&&r.supplierCents>0&&typeof r.capability==="string"&&r.capability.trim()&&r.capability.length<=1000&&typeof r.createdAt==="string"&&["待审核","待确认结算价","可接单","已暂停","已驳回"].includes(r.status)&&(r.status!=="可接单"||typeof r.confirmedAt==="string")))throw Error("承接资格记录异常");
 return rows;
}
export function readEcologyQualifications(org:string,member:string){
 if(!expansionScoped(org,member))return [];
 const provider=readApprovedEcologyProvider(org,member);if(!provider)return [];
 try{return qualificationRows().filter(r=>r.providerId===provider.id)}catch{return []}
}
export async function applyEcologyQualifications(org:string,member:string,ids:string[],capability:string){
 if(!expansionScoped(org,member)||!capability.trim()||capability.trim().length>1000||!ids.length||new Set(ids).size!==ids.length)throw Error("请选择标准服务并填写服务能力及资质说明");
 return ecoLocked(org,member,()=>{
  const p=readApprovedEcologyProvider(org,member),catalog=readEcologySupplyCatalog(),rows=qualificationRows();
  if(!p||ids.some(id=>!catalog.some(s=>s.id===id)||rows.some(r=>r.providerId===p.id&&r.serviceId===id&&r.status!=="已驳回")))throw Error("服务不可申请或已有承接记录");
  const now=new Date().toISOString();
  const next=ids.map(serviceId=>({id:"ECO-QUAL-"+crypto.randomUUID(),providerId:p.id,serviceId,supplierCents:catalog.find(s=>s.id===serviceId)!.supplierCents,capability:capability.trim(),createdAt:now,status:"待审核" as const}));
  localStorage.setItem(ecologyQualificationKey,JSON.stringify([...next,...rows]));window.dispatchEvent(new Event(ecologyProviderChanged));return next;
 });
}
export async function confirmEcologyQualification(org:string,member:string,id:string,expectedCents:number){
 if(!expansionScoped(org,member))throw Error("当前账号不可操作");
 return ecoLocked(org,member,()=>{
  const p=readApprovedEcologyProvider(org,member),rows=qualificationRows(),r=rows.find(x=>x.id===id&&x.providerId===p?.id),current=readEcologySupplyCatalog().find(s=>s.id===r?.serviceId);
  if(!r||r.status!=="待确认结算价"||r.supplierCents!==expectedCents||current?.supplierCents!==expectedCents)throw Error("资格或结算价已变化，请由硕米重新审核");
  localStorage.setItem(ecologyQualificationKey,JSON.stringify(rows.map(x=>x.id===id?{...x,status:"可接单",confirmedAt:new Date().toISOString()}:x)));window.dispatchEvent(new Event(ecologyProviderChanged));
 });
}
function matchingCatalogQualification(org:string,member:string,serviceId:string,cents:number){
 const provider=readApprovedEcologyProvider(org,member);if(!provider||!expansionScoped(org,member))return undefined;
 let rows:EcologyQualification[];try{rows=qualificationRows().filter(r=>r.providerId===provider.id&&r.serviceId===serviceId)}catch{return undefined}
 if(rows.length)return rows.find(r=>r.status==="可接单"&&r.supplierCents===cents&&!!r.confirmedAt);
 // Retain exact previously-approved catalog offers as migrated cooperation; new
 // qualification applications supersede them, including paused/rejected records.
 const product=services.find(s=>s.id===serviceId);
 return readApprovedEcologyOffers(org,member).find(o=>o.category==="企业服务"&&o.name===product?.name&&parseDemoCny(o.price)===cents);
}
function writeEcoRows(org:string,member:string,rows:ServiceRecord[]){
 localStorage.setItem(ecoOrdersKey(org,member),JSON.stringify(rows));
 window.dispatchEvent(new Event(ecologyOrdersChanged));
}
function validDemoPayment(r:ServiceRecord){
 const x=r.commerce;
 return !!(x?.paid&&x.payment?.demo&&x.payment.id==="PAY-DEMO-"+r.id&&x.payment.amountCents===x.price.customerCents);
}
function ecologyRefundFingerprint(order:CommerceOrder){
 return JSON.stringify(order.refunds.map(r=>JSON.stringify([r.id,r.customerCents,r.supplierCents])).sort());
}
function validRefundDecision(d:{fingerprint:string;at:string;note:string}|undefined,order:CommerceOrder){
 return !!d&&d.fingerprint===ecologyRefundFingerprint(order)&&typeof d.note==="string"&&!!d.note.trim()&&d.note.length<=500&&typeof d.at==="string"&&Number.isFinite(Date.parse(d.at));
}
// A platform cost approval makes only the supplier settlement source eligible;
// it never changes buyer acceptance or service completion.
export function ecologyCostClosureAt(org:string,member:string,id:string):string|undefined{
 try{
  const scope={organizationId:org,memberId:member},source={kind:"ecology" as const,id},r=readScopedEcoOrders(org,member).find(v=>v.id===id),p=r?.procurement;
  if(!r||!p||!validDemoPayment(r)||p.id!=="PO-"+id||p.saleId!==id||p.serviceId!==r.serviceId||p.supplierCents!==r.commerce?.price.supplierCents||p.assignee?.organizationId!==org||p.assignee.memberId!==member||!p.assignee.offerId)return;
  const order=readAftercareOrder(scope,source);
  if(!order||readAftercare(scope).some(c=>c.source.kind==="ecology"&&c.source.id===id&&caseOpen(c)))return;
  const n=orderAmounts(order),d=p.costClosures?.at(-1);
  if(n.customerCents===0&&n.supplierCents>0&&validRefundDecision(d,order)&&d?.netSupplierCents===n.supplierCents)return d.at;
 }catch{return undefined}
}
export function ecologyProcurementHold(org:string,member:string,id:string,assigned:boolean){
 try{
  const scope={organizationId:org,memberId:member},source={kind:"ecology" as const,id},order=readAftercareOrder(scope,source);
  if(!order)return "原始订单待核验";
  const cases=readAftercare(scope).filter(c=>c.source.kind==="ecology"&&c.source.id===id);
  if(cases.some(caseOpen))return "售后处理中";
  if(orderAmounts(order).customerCents===0)return "已全额退款";
  if(!assigned&&(cases.some(c=>c.status==="completed")||order.refunds.length)){const p=readScopedEcoOrders(org,member).find(r=>r.id===id)?.procurement;if(orderAmounts(order).customerCents<order.price.supplierCents||!validRefundDecision(p?.refundReconfirmations?.at(-1),order))return "退款后待平台重新确认采购";}
  return "";
 }catch{return "售后记录待核验"}
}
function dispatchAllowsClaim(r:ServiceRecord,org:string,member:string,qualificationId:string){
 const history=r.procurement?.dispatchHistory;
 if(history===undefined)return true; // legacy orders retain their original pool behavior
 if(!Array.isArray(history)||!history.length)return false;
 const d=history.at(-1);
 if(!d||typeof d.id!=="string"||typeof d.note!=="string"||!d.note.trim()||d.note.length>500||typeof d.at!=="string"||!Number.isFinite(Date.parse(d.at)))return false;
 const order=readAftercareOrder({organizationId:org,memberId:member},{kind:"ecology",id:r.id});
 if(!order||d.fingerprint!==ecologyRefundFingerprint(order))return false;
 if(d.mode==="pool")return !d.target;
 if(d.mode!=="reserved")return false;
 const p=readApprovedEcologyProvider(org,member);
 return !!p&&d.target?.organizationId===org&&d.target.memberId===member&&d.target.providerId===p.id&&d.target.qualificationId===qualificationId;
}
function supplierCanHandle(r:ServiceRecord,org:string,member:string){
 const offers=readApprovedEcologyOffers(org,member);
 const product=services.find(p=>p.id===r.serviceId);
 if(product){if(!expansionScoped(org,member)||!validDemoPayment(r)||!r.commerce)return false;const p=r.procurement;if(p&&(p.id!=="PO-"+r.id||p.saleId!==r.id||p.serviceId!==product.id||p.supplierCents!==r.commerce.price.supplierCents))return false;const a=p?.assignee;if(a)return a.organizationId===org&&a.memberId===member;if(p&&p.status!=="待接单")return false;if(ecologyProcurementHold(org,member,r.id,false))return false;const qualification=matchingCatalogQualification(org,member,product.id,r.commerce.price.supplierCents);return !!qualification&&dispatchAllowsClaim(r,org,member,qualification.id);}
 return offers.some(o=>o.id===r.serviceId)&&(!r.commerce||validDemoPayment(r));
}
export function readProviderDemoRequests(org:string,member:string){
 return readScopedEcoOrders(org,member).filter(r=>supplierCanHandle(r,org,member)).map(r=>({...r,contact:undefined,...(services.some(p=>p.id===r.serviceId)?{detail:"由硕米统一核验及中转服务资料；不得直接联系客户。",region:r.serviceId==="shuomi-us-company"?"美国":"中国"}:{})}));
}
export async function advanceProviderDemoRequest(org:string,member:string,id:string,expected?:ServiceRecord["status"],deliverySummary?:string){
 return navigator.locks.request(aftercareKey+":write",()=>ecoLocked(org,member,()=>{
  if(!readApprovedEcologyProvider(org,member))throw Error("没有已入驻的服务商身份");
  const rows=readScopedEcoOrders(org,member);
  const r=rows.find(x=>x.id===id&&supplierCanHandle(x,org,member));
  if(!r||(r.commerce&&!validDemoPayment(r))||!["待确认","服务中"].includes(r.status)||(expected&&r.status!==expected))throw Error("订单状态已变化或未支付，请刷新");
  if(r.procurement){
   const p=r.procurement,now=new Date().toISOString();
   const hold=ecologyProcurementHold(org,member,r.id,!!p.assignee);if(hold)throw Error(hold+"，暂不可继续履约");
   if(p.saleId!==r.id||p.id!=="PO-"+r.id||p.serviceId!==r.serviceId||p.supplierCents!==r.commerce?.price.supplierCents)throw Error("采购单凭证不一致");
   let next:ServiceRecord;
   if(r.status==="待确认"&&p.status==="待接单"&&!p.assignee){const offer=matchingCatalogQualification(org,member,p.serviceId,p.supplierCents);if(!offer||!dispatchAllowsClaim(r,org,member,offer.id))throw Error("承接资格或平台派单已变化");next={...r,status:"服务中",progress:"硕米已安排服务办理",updated:new Date().toLocaleString("sv-SE").slice(0,16),next:"由硕米统一协调办理资料及进度。",procurement:{...p,status:"服务中",assignee:{organizationId:org,memberId:member,offerId:offer.id},claimedAt:now}};}
   else if(r.status==="服务中"&&p.status==="服务中"&&p.assignee?.organizationId===org&&p.assignee.memberId===member){const summary=deliverySummary?.trim();if(p.workflowVersion===1&&(!p.materials||!summary||summary.length>1000))throw Error("请等待硕米确认办理资料，并填写演示交付成果说明");if(p.deliveries?.some(d=>d.status==="待审核"))throw Error("已有待审核成果");const deliveries=summary?[...(p.deliveries??[]),{id:"DELIVERY-"+crypto.randomUUID(),summary,at:now,status:"待审核" as const}]:p.deliveries;next={...r,progress:"服务成果待硕米审核",updated:new Date().toLocaleString("sv-SE").slice(0,16),next:"服务成果已提交硕米，审核后由硕米交付。",procurement:{...p,status:"待硕米审核",submittedAt:now,deliveries}};}
   else throw Error("采购状态已变化，不能重复接单或提交");
   writeEcoRows(org,member,rows.map(x=>x.id===id?next:x));return next;
  }
  const status:ServiceRecord["status"]=r.status==="待确认"?"服务中":"待验收";
  const next:ServiceRecord={...r,status,progress:stageLabel(status),updated:new Date().toLocaleString("sv-SE").slice(0,16),next:status==="待验收"?"服务商已提交演示交付，等待需求方验收。":"服务商已确认演示需求。",...(r.commerce&&status==="待验收"?{commerce:{...r.commerce,deliveredAt:new Date().toISOString()}}:{})};
  writeEcoRows(org,member,rows.map(x=>x.id===id?next:x));return next;
 }));
}
async function changeBuyerCommercialOrder(org:string,member:string,id:string,operation:"pay"|"accept",method:"wallet"|"alipay"|"wechat"="alipay"){
 return navigator.locks.request(aftercareKey+":write",()=>ecoLocked(org,member,async()=>{
  const rows=readScopedEcoOrders(org,member),r=rows.find(x=>x.id===id),x=r?.commerce;
  if(!r||!x||x.id!==id||x.price.kind!=="ecology"||x.price.providerId!==org)throw Error("原交易不存在");
  const now=new Date().toISOString();
  let next:ServiceRecord;
  if(operation==="pay"){
   if(r.status!=="待支付"||x.paid||x.payment||r.procurement)throw Error("订单已支付或状态变化");
   if(!expansionScoped(org,member))throw Error("仅指定管理员演示账号可支付");
    const walletId="ECO-WALLET-"+id;
    if(method==="wallet"||readDemoPurchases(org).some(p=>p.id===walletId)){await commitDemoEcologyWalletPayment(org,r.service,x.price.customerCents,walletId);method="wallet";}
   next={...r,...(services.some(s=>s.id===r.serviceId)?{procurement:{id:"PO-"+id,saleId:id,serviceId:r.serviceId!,supplierCents:x.price.supplierCents,createdAt:now,status:"待接单" as const,workflowVersion:1 as const}}:{}),status:"待确认",progress:stageLabel("待确认"),action:"查看进度",next:"演示付款成功，由硕米安排服务办理。",updated:new Date().toLocaleString("sv-SE").slice(0,16),commerce:{...x,paid:true,payment:{id:"PAY-DEMO-"+id,at:now,amountCents:x.price.customerCents,demo:true,method}}};
  }else{
   if(r.procurement){const hold=ecologyProcurementHold(org,member,r.id,!!r.procurement.assignee);if(hold)throw Error(hold+"，暂不可验收")}
   if(r.status!=="待验收"||!validDemoPayment(r)||!x.deliveredAt||x.acceptedAt||r.procurement&&(r.procurement.status!=="待用户验收"||r.procurement.workflowVersion===1&&r.procurement.deliveries?.at(-1)?.status!=="已通过"))throw Error("尚未完成交付或已验收");
   next={...r,...(r.procurement?{procurement:{...r.procurement,status:"已完成" as const,completedAt:now}}:{}),status:"已完成",progress:stageLabel("已完成"),action:"查看成果",next:"买家已确认演示验收。未配置合同售后期限，暂不允许结算。",updated:new Date().toLocaleString("sv-SE").slice(0,16),commerce:{...x,fulfillment:"completed",acceptedAt:now}};
  }
  writeEcoRows(org,member,rows.map(y=>y.id===id?next:y));return next;
 }));
}
const joinActions:Record<JoinStatus,string>={"待审核":"查看申请进度","待补充资料":"补充申请资料","审核通过":"签署合作协议","已签署":"完成入驻","服务待审核":"查看审核进度","已入驻":"管理我的供应"};

/** Platform-owned customer catalog; provider approvals cannot append public products. */
export function readShowcaseEcologyCatalog(){return services.map(({id,name,category,description,finalCents})=>({id,name,category,description,finalCents}));}

type DialogState =
  | { kind: "service"; service: Service }
  | { kind: "request"; service: Service }
  | { kind: "record"; record: ServiceRecord }
  | { kind: "join"; tab: "requirements" | "preview" };

function AccessibleDialog({ title, children, onClose, side = false }: {
  title: string; children: ReactNode; onClose: () => void; side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const previous = document.activeElement;
    const element = ref.current;
    if (element && !element.open) element.showModal();
    return () => {
      element?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return <dialog ref={ref} className={side ? styles.drawer : styles.dialog} aria-labelledby={label}
    onCancel={e => { e.preventDefault(); onClose(); }}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <header className={styles.dialogHead}><h2 id={label}>{title}</h2><button type="button" aria-label="关闭弹窗" onClick={onClose}><X size={18} /></button></header>
    <div className={styles.dialogBody}>{children}</div>
  </dialog>;
}

export function ShowcaseEcologyServices({ pathname, navigate,organizationId,memberId }: {
  pathname: string; navigate: (path: string) => void;organizationId:string;memberId:string;
}) {
  const isHome = pathname === "/workbench/services";
  const isMarket = pathname.endsWith("/market");
  const isMine = pathname.endsWith("/mine");
  const isJoin = pathname.endsWith("/join");
  const [category, setCategory] = useState("全部服务");
  const [status, setStatus] = useState("全部服务");
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const [serviceType, setServiceType] = useState("全部类型");
  const [order, setOrder] = useState("更新时间");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [commerceError,setCommerceError]=useState("");const [commerceBusy,setCommerceBusy]=useState(false);
  const requestKey=ecoOrdersKey(organizationId,memberId),joinKey=scopeKey(ECO_JOIN_KEY,organizationId,memberId);
  const [extraRecords,setExtraRecords]=useState<ServiceRecord[]>(()=>readScopedEcoOrders(organizationId,memberId));
  const [requestDraft,setRequestDraft]=useState<RequestDraft>({region:"",details:"",contactName:"",contactWay:""});
  const [joinDraft,setJoinDraft]=useState<JoinDraft>({company:"",contact:"",category:"企业服务",region:"",description:""});
  const [joinRecord,setJoinRecord]=useState<JoinRecord|null>(()=>readScopedJoin(organizationId,memberId));
  useEffect(()=>{setJoinRecord(readScopedJoin(organizationId,memberId));const refresh=()=>{const rows=readScopedEcoOrders(organizationId,memberId);setExtraRecords(rows);setDialog(d=>d?.kind==="record"&&rows.some(r=>r.id===d.record.id)?{kind:"record",record:rows.find(r=>r.id===d.record.id)!}:d)};const onStorage=(e:StorageEvent)=>{if(e.key===requestKey||e.key===aftercareKey||e.key===null)refresh()};refresh();window.addEventListener(ecologyRequestChanged,refresh);window.addEventListener(aftercareChanged,refresh);window.addEventListener("storage",onStorage);return()=>{window.removeEventListener(ecologyRequestChanged,refresh);window.removeEventListener(aftercareChanged,refresh);window.removeEventListener("storage",onStorage)}},[organizationId,memberId,requestKey]);
  const onboardingReview=useDemoReview("providerReview",organizationId,memberId,joinRecord?.bridgeReviewId);
  const [joinError,setJoinError]=useState("");
  useEffect(()=>{
   if(!joinRecord?.bridgeReviewId||joinRecord.status!=="待审核"||onboardingReview?.id!==joinRecord.bridgeReviewId||onboardingReview.status==="待审核")return;
   const approved=onboardingReview.status==="已通过";
   const next:JoinRecord={...joinRecord,status:approved?"审核通过":"待补充资料",subjectVerified:approved,reviewNote:onboardingReview.reviewNote||(approved?"后台演示初审通过，请确认合作协议。":"后台初审未通过，请补充申请资料。")};
   try{localStorage.setItem(joinKey,JSON.stringify(next));setJoinRecord(next);window.dispatchEvent(new Event("shuomi:ecology-catalog-changed"))}catch{setJoinError("审核结果已收到，但本地保存失败")}
  },[joinRecord,onboardingReview]);

  const [subjectType,setSubjectType]=useState("企业");
  const [documents,setDocuments]=useState<string[]>([]);
  const [agreement,setAgreement]=useState(false);
  
  const marketServices=services;
  const [paymentMethod,setPaymentMethod]=useState<"wallet"|"alipay"|"wechat">("alipay");
  const {purchases}=useDemoPurchases(organizationId);
  const wallet=reconcileDemoPurchases(purchases,organizationId);
  const walletReceipt=dialog?.kind==="record"&&dialog.record.commerce?purchases.find(p=>p.id==="ECO-WALLET-"+dialog.record.id&&p.type==="生态服务"&&p.status==="模拟购买成功"&&Math.round(p.amountCny*100)===dialog.record.commerce!.price.customerCents&&p.detail===dialog.record.service):undefined;
  const activePaymentMethod=walletReceipt?"wallet":paymentMethod;
  const [showExamples,setShowExamples]=useState(true);
  const allRecords=useMemo(()=>[...extraRecords,...(showExamples?records:[])],[extraRecords,showExamples]);
  const saveJoin=(next:JoinRecord)=>{try{localStorage.setItem(joinKey,JSON.stringify(next));setJoinRecord(next);window.dispatchEvent(new Event(ecologyProviderChanged))}catch{setJoinError("保存失败，请检查浏览器存储权限")}};
  const createRequest=async()=>{
    if(!dialog||dialog.kind!=="request"||commerceBusy||!requestDraft.region.trim()||!requestDraft.details.trim()||!requestDraft.contactName.trim()||!requestDraft.contactWay.trim())return;
    const selected=dialog.service,draft={...requestDraft};setCommerceBusy(true);setCommerceError("");
    try{
     const record=await ecoLocked(organizationId,memberId,()=>{
      const now=new Date(),id="DEMO-"+crypto.randomUUID();
      const product=services.find(v=>v.id===selected.id);
      if(!product||product.finalCents!==selected.finalCents)throw Error("服务或价格已变化，请返回市场重新确认");
      if(!product.finalCents||organizationId!=="SM-ENT-000001"||memberId!=="admin")throw Error("当前仅管理员演示账号可模拟购买");
      const configured=readDemo<{schema:number;items:Record<string,{supplierCents:number}>}|null>("shuomi:ecology-platform-service-terms-demo-v2",null);
      const supplierCents=configured?.items?.[product.id]?.supplierCents??35000;
      if(!Number.isSafeInteger(supplierCents)||supplierCents<=0||supplierCents>product.finalCents)throw Error("供货价配置异常");
      const price=quoteProviderOrder({kind:"ecology",providerId:organizationId,itemId:product.id,currency:"CNY",quantity:1,supplierUnitCents:supplierCents,rules:{item:{id:"SHUOMI-ECO-"+product.id,version:"V2",mode:"fixed",basisPoints:0,fixedCents:product.finalCents-supplierCents,fixedBasis:"unit"}}});
      const status:ServiceRecord["status"]="待支付";
      const row:ServiceRecord={id,service:product.name,serviceId:product.id,status,progress:stageLabel(status),updated:now.toLocaleString("sv-SE").slice(0,16),action:"去支付",next:"等待模拟支付；付款后生成采购待办。",detail:draft.details,contact:draft.contactName+" · "+draft.contactWay,region:draft.region,commerce:{id,price,paid:false,fulfillment:"pending",eligibleAt:null,openDispute:false,refunds:[]}};
      writeEcoRows(organizationId,memberId,[row,...readScopedEcoOrders(organizationId,memberId)]);return row;
     });
     setRequestDraft({region:"",details:"",contactName:"",contactWay:""});setPaymentMethod("alipay");setDialog({kind:"record",record});go("/mine");
    }catch(e){setCommerceError(e instanceof Error?e.message:"保存失败")}finally{setCommerceBusy(false)}
  };
  const advanceRecord=async(record:ServiceRecord)=>{
    if(record.status==="已完成"||record.commerce||commerceBusy)return;
    setCommerceBusy(true);setCommerceError("");
    try{const updated=await ecoLocked(organizationId,memberId,()=>{
     const rows=readScopedEcoOrders(organizationId,memberId),fresh=rows.find(r=>r.id===record.id);
     if(!fresh||fresh.commerce||fresh.status!==record.status||fresh.status==="已完成"||fresh.status==="待支付")throw Error("需求状态已变化，请刷新");
     const next=stages[stages.indexOf(fresh.status)+1];
     const row={...fresh,status:next,progress:stageLabel(next),updated:new Date().toLocaleString("sv-SE").slice(0,16),next:next==="已完成"?"演示服务已完成，可查看过程记录。":"进入下一阶段，可继续模拟办理进度。"};
     writeEcoRows(organizationId,memberId,rows.map(r=>r.id===row.id?row:r));return row;
    });setDialog({kind:"record",record:updated})}catch(e){setCommerceError(e instanceof Error?e.message:"处理失败")}finally{setCommerceBusy(false)}
  };
  const buyerAction=async(record:ServiceRecord,action:"pay"|"accept")=>{
   if(commerceBusy)return;setCommerceBusy(true);setCommerceError("");
   try{const updated=await changeBuyerCommercialOrder(organizationId,memberId,record.id,action,activePaymentMethod);setDialog({kind:"record",record:updated})}
   catch(e){setCommerceError(e instanceof Error?e.message:"处理失败")}finally{setCommerceBusy(false)}
  };
  const go = (route: string) => navigate("/workbench/services" + route + "?preview=1");
  const reset = () => {
    setCategory("全部服务"); setStatus("全部服务");
    setDraftSearch(""); setSearch(""); setServiceType("全部类型"); setOrder("更新时间");
  };
  const filteredServices = useMemo(() => marketServices.filter(s =>
    (category === "全部服务" || category === s.category) &&
    [s.name, s.description, s.category, ...s.points].join(" ").toLowerCase().includes(search.trim().toLowerCase())), [category, search, marketServices]);
  const filteredRecords = useMemo(() => allRecords.filter(r =>
    (status === "全部服务" || r.status === status) &&
    (serviceType === "全部类型" || r.service === serviceType) &&
    [r.service, r.id, r.progress, r.status].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => order === "最早更新" ? a.updated.localeCompare(b.updated) : b.updated.localeCompare(a.updated)), [allRecords,status, serviceType, order, search]);

  function Header({ section, title, description }: { section: string; title: string; description: string }) {
    return <header className={styles.head}><small>生态服务 / {section}</small><h1>{title}</h1><p>{description}</p></header>;
  }
  return <main className={styles.page} data-eco-page={isHome ? "home" : isMarket ? "market" : isMine ? "mine" : "join"}>
    {isHome && <>
      <Header section="总览" title="连接专业服务资源，补齐跨境经营关键环节" description="连接企业设立、品牌保护和店铺运营等专业服务资源，支持需求对接、交付跟进与统一管理。" />
      <section className={styles.homeCards} aria-label="生态服务入口">
        {[
          ["服务市场", "提供硕米统一定价的企业设立与品牌保护服务，可查看服务范围、办理周期及费用说明。", "专业服务", "浏览服务市场", "/market", "#62a9ff"],
          ["我的服务", "集中管理已提交和正在交付的服务需求，及时查看确认进度、交付节点及售后状态。", "需求管理", "查看我的服务", "/mine", "#4fd1bd"],
          ["申请加入", "面向具备专业能力的机构与服务团队，了解入驻条件，申请服务供货资格。", "生态合作", "了解入驻要求", "/join", "#ad8aff"],
        ].map(([title, body, tag, button, route, color]) => <article key={title} className={styles.homeCard} style={{ "--accent": color } as CSSProperties}>
          <div className={styles.cardHead}><h2>{title}</h2><span>{tag}</span></div><p>{body}</p><button type="button" onClick={() => go(route)}>{button}</button>
        </article>)}
      </section>
      <section className={styles.howto}><header><h2>如何获取服务</h2><p>按需选择服务，确认方案后提交需求，并持续跟进服务交付</p></header>
        <div className={styles.howtoGrid}>{[
          ["01", "查找服务", "按企业设立、品牌保护与店铺运营等业务场景筛选适合的服务，核对服务内容与适用地区。"],
          ["02", "了解方案", "了解服务范围、办理周期与费用，对关键交付条件进行确认，避免后续理解偏差。"],
          ["03", "提交需求", "填写业务目标、地区及具体要求，确认联系方式和需求范围，由硕米进一步确认方案。"],
          ["04", "跟进交付", "在「我的服务」查看办理阶段，跟进交付成果及待确认事项，必要时联系硕米。"],
        ].map(([n, name, desc], i) => <article data-step={i} key={n}><b>{n}</b><h3>{name}</h3><p>{desc}</p></article>)}</div>
      </section>
      <section className={styles.homeNotes}>
        <article><small>服务管理</small><h3>在哪里查看进度</h3><p>进入「我的服务」后，可按服务状态跟进确认事项、办理节点及交付结果，必要时与硕米核对。</p></article>
        <article><small>费用与资质</small><h3>服务信息如何确认</h3><p>申请前重点核对服务范围、报价与办理周期，并确认机构资质、资料要求和交付方式。</p></article>
      </section>
    </>}

    {isMarket && <>
      <Header section="服务市场" title="服务市场" description="硕米统一定价、统一服务，提供企业注册与品牌保护服务。" />
      <div className={styles.marketControls}>
        <div className={styles.segmentRow}><div><strong>服务分类</strong><small>按业务类型筛选专业服务</small></div>
          <div className={styles.segments}>{["全部服务",...new Set(marketServices.map(s=>s.category))].map(v=>[v,v+" "+marketServices.filter(s=>v==="全部服务"||s.category===v).length]).map(([value,label])=><button type="button" key={value} aria-pressed={category===value} onClick={()=>setCategory(value)}>{label}</button>)}</div>
        </div>
        <form className={styles.filterBar} onSubmit={e=>{e.preventDefault();setSearch(draftSearch);}}>
          <label className={styles.searchBox}><Search size={16} aria-hidden="true" /><input aria-label="搜索服务名称或关键词" placeholder="搜索服务名称或关键词" value={draftSearch} onChange={e=>setDraftSearch(e.target.value)}/></label>
          <button type="button" onClick={reset}>重置</button><button type="submit" className={styles.primary}>确认</button>
        </form>
      </div>
      {filteredServices.length ? <section className={styles.serviceGrid} aria-label="服务列表">
        {filteredServices.map(s => <article key={s.id} className={styles.serviceCard} style={{ "--accent": s.color } as CSSProperties}>
          <div className={styles.serviceCardTop}><span className={styles.serviceIcon}><s.Icon size={23} aria-hidden="true" /></span><div><div className={styles.serviceCardTitle}><h2>{s.name}</h2></div><p>{s.description}</p></div></div>
          <div className={styles.points}><strong>服务要点</strong><ul>{s.points.map(point=><li key={point}>{point}</li>)}</ul></div>
           <div className={styles.platformPrice}><small>硕米服务价</small><strong>¥{(s.finalCents!/100).toFixed(2)}</strong></div>
          <button type="button" onClick={()=>{setCommerceError("");setDialog({kind:"service",service:s})}}>查看详情</button>
        </article>)}
      </section> : <p className={styles.empty}>没有找到匹配的服务，请调整分类或搜索条件。</p>}
      <section className={styles.marketNotes}>
        <article><h2>服务流程</h2><div><span>了解方案</span><span>确认需求</span><span>服务交付</span></div><p>办理与交付进展，可在「我的服务」中查看。</p></article>
        <article><h2>服务说明</h2><div><span>服务范围</span><span>费用标准</span><span>办理周期</span></div><p>硕米统一定价、承接需求与交付；具体办理条件及费用范围由硕米确认。</p></article>
      </section>
    </>}

    {isMine && <>
      <Header section="我的服务" title="我的服务" description="统一查看已提交和正在交付的服务，跟进确认、交付与售后进度。" />
      <section className={styles.segmentRow}><div><strong>服务状态</strong><small>按当前状态快速查看需要跟进的服务</small></div>
        <div className={styles.segments}>{[["全部服务","全部服务"],["待支付","待支付"],["待确认","待确认"],["服务中","服务中"],["待验收","待验收"],["已完成","已完成"]].map(([val,label])=><button type="button" key={val} aria-pressed={status===val} onClick={()=>setStatus(val)}>{label} {val==="全部服务"?allRecords.length:allRecords.filter(r=>r.status===val).length}</button>)}</div>
      </section>
      <form className={styles.filterBar} onSubmit={e=>{e.preventDefault();setSearch(draftSearch);}}>
        <label className={styles.searchBox}><Search size={16} aria-hidden="true"/><input aria-label="搜索服务名称或服务编号" placeholder="搜索服务名称或服务编号" value={draftSearch} onChange={e=>setDraftSearch(e.target.value)}/></label>
        <select aria-label="服务类型" value={serviceType} onChange={e=>setServiceType(e.target.value)}>{["全部类型",...new Set([...marketServices.map(s=>s.name),...allRecords.map(r=>r.service)])].map(x=><option key={x}>{x}</option>)}</select>
        <select aria-label="更新时间" value={order} onChange={e=>setOrder(e.target.value)}><option>更新时间</option><option>最近更新</option><option>最早更新</option></select>
        <button type="button" onClick={reset}>重置</button><button type="submit" className={styles.primary}>确定</button>
      </form>
      <section className={styles.recordsPanel} aria-label="服务记录">
        <header><h2>服务记录</h2><div className={styles.recordOptions}><small>共 {filteredRecords.length} 项 · 本地演示</small><label><input type="checkbox" checked={showExamples} onChange={e=>setShowExamples(e.target.checked)}/> 显示预置案例</label></div></header>
        <div className={styles.tableScroll}><div className={styles.records}>
          <div className={styles.tableHeader}><span>服务名称</span><span>服务状态</span><span>当前进度</span><span>更新时间</span><span>操作</span></div>
          {filteredRecords.map(r=><div className={styles.recordRow} key={r.id}>
            <div><strong>{r.service}</strong><small>{r.id}</small></div>
            <div><span className={styles.status} data-status={r.status}>{r.status}</span></div>
            <div>{r.progress}</div><time dateTime={r.updated.replace(" ","T")}>{r.updated}</time>
            <button type="button" onClick={()=>{setCommerceError("");setPaymentMethod("alipay");setDialog({kind:"record",record:r})}}>{r.action}</button>
          </div>)}
          {!filteredRecords.length&&<p className={styles.empty}>没有符合筛选条件的服务记录。</p>}
        </div></div>
      </section>
    </>}

    {isJoin && <>
      <Header section="申请加入" title="申请加入" description="面向专业服务机构与团队开放入驻，成为硕米认证生态服务商。" />
      <section className={styles.joinHero}><div><small>生态合作</small><h2>成为硕米认证服务商</h2><p>提供机构资质、服务范围与案例信息，经审核后可申请上架生态服务。</p></div>
        <aside><span>审核周期</span><strong>预计 3–7 个工作日</strong><small>以资料完整性及实际审核情况为准</small></aside>
      </section>
      <section className={styles.joinGrid}>
        <article className={styles.joinFlow}><h2>入驻流程</h2>
          {[
            ["01","提交机构资料","填写主体资料、服务领域与主要覆盖区域","资料准备"],
            ["02","资质与案例审核","统一审核主体真实性、行业资质及服务能力","资质审核"],
            ["03","签署合作协议","确认服务规范、交付标准与平台合作规则","合作确认"],
            ["04","申请承接服务","入驻后从硕米标准服务目录申请承接资格","资格确认"],
          ].map(([n,title,detail,state],i)=><div className={styles.joinStep} key={n} data-step={i}><b>{n}</b><span><strong>{title}</strong><small>{detail}</small></span><em>{state}</em></div>)}
        </article>
        <aside className={styles.joinAside}><h2>申请入口</h2>
          <div className={styles.joinInfo}><strong>入驻要求</strong><p>主体资质、服务能力与交付条件</p></div>
          <div className={styles.joinInfo}><strong>申请资料</strong><p>机构信息、资质证明及服务案例</p></div>
          {joinRecord&&<div className={styles.joinInfo}><strong>{joinRecord.status}</strong><p>申请编号：{joinRecord.id}</p>{joinRecord.reviewNote&&<p>{joinRecord.reviewNote}</p>}</div>}
          <button type="button" className={styles.primary} onClick={()=>{if(joinRecord?.status==="已入驻"&&readApprovedEcologyProvider(organizationId,memberId)){navigate("/workbench/my-supply/ecology?preview=1");return}if(joinRecord){setJoinDraft(joinRecord);setSubjectType(joinRecord.subjectType??"企业");setDocuments(joinRecord.documents??[]);}setDialog({kind:"join",tab:!joinRecord||joinRecord.status==="待补充资料"?"requirements":"preview"})}}>{joinRecord?joinActions[joinRecord.status]:"提交入驻申请"}</button>
          <section className={styles.joinNotice}><strong>合作说明</strong><p>入驻后可申请承接硕米标准服务。服务目录与销售价格由硕米统一管理，服务商负责履约，客户沟通由硕米中转。</p></section>
        </aside>
      </section>
    </>}

    {dialog?.kind==="service" && <AccessibleDialog key={"service:"+dialog.service.id} title={dialog.service.name+" · 服务详情"} onClose={()=>setDialog(null)}>
      <div className={styles.serviceDetailLead}>
        <span className={styles.serviceDetailIcon} style={{"--service-accent":dialog.service.color} as CSSProperties}><dialog.service.Icon size={27} aria-hidden="true"/></span>
        <div><span className={styles.serviceCategory}>{dialog.service.category}</span><h3>{dialog.service.name}</h3><p>{dialog.service.description}</p></div>
      </div>
      <div className={styles.serviceDetailTags}><span>专业服务</span><span>方案评估</span><span>按需交付</span></div>
      <div className={styles.serviceDetailGrid}>
        <section className={styles.serviceDetailPanel}><h3>服务要点</h3><ul className={styles.dialogList}>{dialog.service.points.map(t=><li key={t}><CheckCircle2 size={16}/>{t}</li>)}</ul></section>
        <div className={styles.serviceDetailAside}>
          <section className={styles.serviceDetailPanel}><h3>服务范围</h3><p>{dialog.service.providerNote}</p></section>
          <section className={styles.serviceDetailPanel}><h3>办理周期与费用</h3><p>{dialog.service.finalCents!==undefined?"平台服务价：¥"+(dialog.service.finalCents/100).toFixed(2)+" / 次":"办理周期及服务费用由服务方根据具体需求评估，并在双方确认方案后提供。"}</p></section>
        </div>
      </div>
      <p className={styles.disclaimer}>服务信息为本地演示，具体服务范围、费用包含项、办理条件及交付周期由硕米确认。</p>
      <footer className={styles.dialogActions}><button type="button" onClick={()=>setDialog(null)}>关闭</button><button type="button" className={styles.primary} disabled={!services.some(s=>s.id===dialog.service.id)&&dialog.service.finalCents===undefined} onClick={()=>{setPaymentMethod("alipay");setDialog({kind:"request",service:dialog.service})}}>立即购买</button></footer>
    </AccessibleDialog>}
    {dialog?.kind==="request" && <AccessibleDialog key={"request:"+dialog.service.id} title="购买服务 · 填写需求" onClose={()=>setDialog(null)}>
      <div className={styles.requestIntro}><strong>{dialog.service.name}</strong><p>填写业务需求，创建服务申请并在「我的服务」追踪办理进度。</p></div>
      {dialog.service.finalCents!==undefined&&<div className={styles.requestIntro}><strong>硕米服务价：¥{(dialog.service.finalCents/100).toFixed(2)}</strong><p>确认需求后进入统一模拟收银台，不发生真实付款。</p></div>}
      {commerceError&&<p role="alert">{commerceError}</p>}
      <form className={styles.ecoForm} onSubmit={e=>{e.preventDefault();void createRequest()}}>
        <label>服务地区 *<input required value={requestDraft.region} onChange={e=>setRequestDraft(p=>({...p,region:e.target.value}))} placeholder="例如：美国 / 加利福尼亚"/></label>
        <label>需求说明 *<textarea required rows={4} value={requestDraft.details} onChange={e=>setRequestDraft(p=>({...p,details:e.target.value}))} placeholder="说明业务目标、当前情况及希望交付的成果"/></label>
        <div className={styles.ecoFormRow}><label>联系人 *<input required value={requestDraft.contactName} onChange={e=>setRequestDraft(p=>({...p,contactName:e.target.value}))} placeholder="联系人姓名"/></label><label>联系方式 *<input required value={requestDraft.contactWay} onChange={e=>setRequestDraft(p=>({...p,contactWay:e.target.value}))} placeholder="仅供硕米联系，不向供应商公开"/></label></div>
        <p className={styles.demoHint}>演示申请保存在当前浏览器，不会向实际服务商发送信息或产生费用。</p>
        <footer className={styles.dialogActions}><button type="button" onClick={()=>setDialog({kind:"service",service:dialog.service})}>返回详情</button><button type="submit" className={styles.primary} disabled={commerceBusy}>提交订单</button></footer>
      </form>
    </AccessibleDialog>}
    {dialog?.kind==="record" && <AccessibleDialog key={"record:"+dialog.record.id} title={dialog.record.status==="待支付"?"订单支付":"服务办理进度"} side={dialog.record.status!=="待支付"} onClose={()=>setDialog(null)}>
      <div className={styles.drawerSummary}><small>{dialog.record.id}</small><h3>{dialog.record.service}</h3><span className={styles.status} data-status={dialog.record.status}>{dialog.record.status}</span><p>{dialog.record.progress}</p></div>
      <h3>办理阶段</h3>
      <div className={styles.progressSteps}>{["需求提交","需求确认","服务办理","交付验收"].map((step,i)=>{
        const current=dialog.record.status==="待支付"?0:dialog.record.status==="待确认"?1:dialog.record.status==="服务中"?2:dialog.record.status==="待验收"?3:4;
        return <div key={step} data-complete={i<current} data-active={i===Math.min(current-1,3)}><b>{i+1}</b><span><strong>{step}</strong><small>{i<current?"示例阶段":"待开始"}</small></span></div>;
      })}</div>
      <h3>当前事项</h3><p>{dialog.record.next}</p>{dialog.record.procurement&&ecologyProcurementHold(organizationId,memberId,dialog.record.id,!!dialog.record.procurement.assignee)&&<p role="status">{ecologyProcurementHold(organizationId,memberId,dialog.record.id,!!dialog.record.procurement.assignee)}</p>}{dialog.record.procurement?.workflowVersion===1&&<div className={styles.requestIntro}><strong>办理资料状态</strong><p>{dialog.record.procurement.materials?"硕米已核验演示办理资料":"等待硕米核验演示办理资料"}</p>{["待验收","已完成"].includes(dialog.record.status)&&dialog.record.procurement.deliveries?.at(-1)?.status==="已通过"&&<><strong>硕米已审核交付的成果（演示）</strong><p>{dialog.record.procurement.deliveries.at(-1)?.summary}</p></>}</div>}
      {dialog.record.detail?<div className={styles.requestIntro}><strong>申请信息</strong><p>{dialog.record.region} · {dialog.record.detail}</p><small>{dialog.record.contact}</small></div>:null}
      {dialog.record.commerce&&<div className={styles.requestIntro}><strong>成交价：¥{(dialog.record.commerce.price.customerCents/100).toFixed(2)}</strong><p>{validDemoPayment(dialog.record)?"模拟支付成功 · "+dialog.record.commerce.payment?.id:"待模拟支付"}</p></div>}
      {commerceError&&<p role="alert">{commerceError}</p>}
      {dialog.record.status==="待支付"&&dialog.record.commerce&&<section className={styles.cashier} aria-label="支付方式"><h3>选择支付方式</h3><div className={styles.drawerTabs}><button type="button" aria-pressed={activePaymentMethod!=="wallet"} disabled={!!walletReceipt} onClick={()=>setPaymentMethod("alipay")}>扫码支付</button>{organizationId==="SM-ENT-000001"&&memberId==="admin"&&services.some(p=>p.id===dialog.record.serviceId)&&<button type="button" aria-pressed={activePaymentMethod==="wallet"} onClick={()=>setPaymentMethod("wallet")}>钱包支付</button>}</div>{activePaymentMethod==="wallet"?<div className={styles.requestIntro}><strong>钱包可用余额：¥{wallet.recordedBalance.toFixed(2)}</strong><p>{walletReceipt?"已有钱包扣款凭证，确认后恢复原交易，不会重复扣款。":wallet.ok&&wallet.recordedBalance*100>=dialog.record.commerce.price.customerCents?"支付后余额：¥"+(wallet.recordedBalance-dialog.record.commerce.price.customerCents/100).toFixed(2):"钱包余额不足或账本异常，请选择扫码支付。"}</p></div>:<div className={styles.requestIntro}><div className={styles.drawerTabs}><button type="button" aria-pressed={activePaymentMethod==="alipay"} onClick={()=>setPaymentMethod("alipay")}>支付宝</button><button type="button" aria-pressed={activePaymentMethod==="wechat"} onClick={()=>setPaymentMethod("wechat")}>微信支付</button></div><p>扫码支付模拟：当前未接入商户支付接口，不提供可付款二维码。</p></div>}</section>}
      {validDemoPayment(dialog.record)&&<DemoAftercarePanel key={dialog.record.id} organizationId={organizationId} memberId={memberId} source={{kind:"ecology",id:dialog.record.id}} actor="buyer"/>}<p className={styles.demoHint}>本地模拟流程，不代表真实服务商已受理或实际完成交付。</p>
      <footer className={styles.dialogActions}><button type="button" onClick={()=>setDialog(null)}>关闭</button>{dialog.record.commerce?dialog.record.status==="待支付"?<button type="button" className={styles.primary} disabled={commerceBusy||(activePaymentMethod==="wallet"&&(!wallet.ok||!walletReceipt&&Math.round(wallet.recordedBalance*100)<dialog.record.commerce.price.customerCents))} onClick={()=>void buyerAction(dialog.record,"pay")}>{activePaymentMethod==="wallet"?"确认钱包模拟支付":"模拟支付成功"}</button>:dialog.record.status==="待验收"?<button type="button" className={styles.primary} disabled={commerceBusy||!!(dialog.record.procurement&&ecologyProcurementHold(organizationId,memberId,dialog.record.id,!!dialog.record.procurement.assignee))} onClick={()=>void buyerAction(dialog.record,"accept")}>确认验收（演示）</button>:null:dialog.record.id.startsWith("DEMO-")&&dialog.record.status!=="已完成"?<button type="button" className={styles.primary} disabled={commerceBusy} onClick={()=>void advanceRecord(dialog.record)}>模拟推进至下一阶段</button>:null}</footer>
    </AccessibleDialog>}
    {dialog?.kind==="join" && <AccessibleDialog key={"join:"+dialog.tab} title="申请加入 · 入驻资料" onClose={()=>setDialog(null)}>
      <div className={styles.drawerTabs}><button type="button" aria-pressed={dialog.tab==="requirements"} onClick={()=>setDialog({kind:"join",tab:"requirements"})}>申请资料</button><button type="button" aria-pressed={dialog.tab==="preview"} onClick={()=>setDialog({kind:"join",tab:"preview"})}>后续流程</button></div>
      {dialog.tab==="requirements"?<form className={styles.ecoForm} onSubmit={async e=>{e.preventDefault();if(joinRecord&&joinRecord.status!=="待补充资料")return;try{const review=await submitDemoReview("providerReview",organizationId,memberId);const next:JoinRecord={...joinDraft,id:joinRecord?.id??"JOIN-"+Date.now(),bridgeReviewId:review?.id,status:"待审核",subjectType,documents,subjectVerified:false};localStorage.setItem(joinKey,JSON.stringify(next));saveJoin(next);setJoinError("");setDialog({kind:"join",tab:"preview"})}catch{setJoinError("保存演示申请失败，请检查浏览器存储权限。")}}}>
        <div className={styles.requestIntro}><strong>主体信息</strong><p>无需提前完成主体认证，平台将在入驻时统一审核主体资料。</p></div>
        <label>主体类型<select value={subjectType} onChange={e=>setSubjectType(e.target.value)}><option>企业</option><option>个体工商户</option><option>个人</option></select></label>
        <label>机构名称 *<input required value={joinDraft.company} onChange={e=>setJoinDraft(p=>({...p,company:e.target.value}))} placeholder="请输入机构或团队名称"/></label>
        <div className={styles.ecoFormRow}><label>联系人及联系方式 *<input required value={joinDraft.contact} onChange={e=>setJoinDraft(p=>({...p,contact:e.target.value}))} placeholder="姓名 / 手机或邮箱"/></label><label>服务领域 *<select value={joinDraft.category} onChange={e=>setJoinDraft(p=>({...p,category:e.target.value}))}><option>企业服务</option><option>店铺服务</option></select></label></div>
        <label>覆盖地区 *<input required value={joinDraft.region} onChange={e=>setJoinDraft(p=>({...p,region:e.target.value}))} placeholder="主要服务国家和地区"/></label>
        <label>资质与服务能力说明 *<textarea required rows={4} value={joinDraft.description} onChange={e=>setJoinDraft(p=>({...p,description:e.target.value}))} placeholder="介绍机构资质、团队经验、服务案例及交付方式"/></label>
        <label>主体资质及代表案例<input type="file" multiple accept="image/*,.pdf" onChange={e=>setDocuments(p=>[...new Set([...p,...Array.from(e.target.files??[]).map(f=>f.name)])])}/></label>
        {documents.length>0&&<div className={styles.requestIntro}>{documents.map(name=><div key={name}>{name} <button type="button" onClick={()=>setDocuments(p=>p.filter(x=>x!==name))}>移除</button></div>)}</div>}
        <p>演示附件仅保存文件名称；正式审核需核验原件。</p>
        <p className={styles.demoHint}>演示入驻申请保存在当前浏览器，可以继续模拟审核流程。</p>
        <footer className={styles.dialogActions}><button type="button" onClick={()=>setDialog(null)}>取消</button><button type="submit" className={styles.primary} disabled={!!joinRecord&&joinRecord.status!=="待补充资料"}>提交入驻申请</button></footer>
      </form>:<>
        {joinRecord?<div className={styles.requestIntro}><strong>{joinRecord.company}</strong><p>申请编号：{joinRecord.id}</p><span className={styles.status}>{joinRecord.status}</span><p>{joinRecord.description}</p></div>:<p>填写并提交入驻申请后，可以在这里查看审核流程。</p>}
        <div className={styles.progressSteps}>{["申请提交","资质审核","确认合作","开通身份"].map((x,i)=><div key={x}><b>{i+1}</b><span><strong>{x}</strong><small>{joinRecord?(i===0?"已提交":i===1?(joinRecord.subjectVerified?"审核通过":joinRecord.status):i===2?(joinRecord.agreementAt?"已签署": "待办理"):joinRecord.status==="已入驻"?"已开通":"待办理"):"待提交"}</small></span></div>)}</div>
        {joinError&&<p role="alert">{joinError}</p>}{joinRecord?.bridgeReviewId&&<p>后台审核编号：{joinRecord.bridgeReviewId}</p>}{joinRecord?.reviewNote&&<p role="status">{joinRecord.reviewNote}</p>}
        {joinRecord?.status==="审核通过"&&<div className={styles.requestIntro}><strong>生态服务商合作协议（演示）</strong><p>服务商须真实披露资质、价格及交付范围，保护客户信息，按约定完成交付及售后。</p><label><input type="checkbox" checked={agreement} onChange={e=>setAgreement(e.target.checked)}/> 我已阅读并同意合作规则</label></div>}
        
        <p className={styles.demoHint}>演示审核及协议不代表实际认证或真实签署；入驻身份不等于接单资格。</p>
        <footer className={styles.dialogActions}><button type="button" onClick={()=>{if(joinRecord){setJoinDraft(joinRecord);setSubjectType(joinRecord.subjectType??"企业");setDocuments(joinRecord.documents??[])}setDialog({kind:"join",tab:"requirements"})}}>返回申请资料</button>
          {joinRecord?.status==="待审核"&&<><button type="button" onClick={async()=>{const reason="请补充主体资质及代表案例。";if(joinRecord.bridgeReviewId&&!await simulateDemoReviewDecision("providerReview",organizationId,memberId,joinRecord.bridgeReviewId,"未通过",reason)){setJoinError("该审核已处理或无法保存，请刷新。");return}saveJoin({...joinRecord,status:"待补充资料",reviewNote:reason})}}>模拟退回补充</button><button type="button" className={styles.primary} onClick={async()=>{const reason="主体与服务能力模拟审核通过";if(joinRecord.bridgeReviewId&&!await simulateDemoReviewDecision("providerReview",organizationId,memberId,joinRecord.bridgeReviewId,"已通过",reason)){setJoinError("该审核已处理或无法保存，请刷新。");return}saveJoin({...joinRecord,status:"审核通过",subjectVerified:true,reviewNote:reason})}}>模拟审核通过</button></>}
          {joinRecord?.status==="待补充资料"&&<button type="button" className={styles.primary} onClick={()=>{setJoinDraft(joinRecord);setDialog({kind:"join",tab:"requirements"})}}>补充申请资料</button>}
          {joinRecord?.status==="审核通过"&&<button type="button" className={styles.primary} disabled={!agreement} onClick={()=>saveJoin({...joinRecord,status:"已入驻",agreementAt:new Date().toISOString()})}>确认签署协议</button>}
          {(joinRecord?.status==="已签署"||joinRecord?.status==="服务待审核")&&joinRecord.subjectVerified&&joinRecord.agreementAt&&<button type="button" className={styles.primary} onClick={()=>saveJoin({...joinRecord,status:"已入驻"})}>完成入驻</button>}
          {joinRecord?.status==="已入驻"&&<button type="button" className={styles.primary} onClick={()=>{setDialog(null);navigate("/workbench/my-supply/ecology?preview=1")}}>前往申请承接服务</button>}
          <button type="button" onClick={()=>setDialog(null)}>关闭</button>
        </footer>
      </>}
    </AccessibleDialog>}
  </main>;
}
