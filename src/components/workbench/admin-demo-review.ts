"use client";
import {useEffect,useState} from "react";
export type ReviewSection="catalogReview"|"toolCustom"|"agentCustom"|"providerReview"|"verify";
export type ReviewStatus="待审核"|"已通过"|"未通过";
export type DemoReview={schema:1;section:ReviewSection;id:string;organizationId:string;memberId:string;status:ReviewStatus;createdAt:string;updatedAt:string;reviewNote?:string};
const prefix="shuomi:admin-review-demo-v1:";
const scope=(org:string,member:string)=>org==="SM-ENT-000001"&&member==="admin";
const key=(section:ReviewSection,id:string)=>prefix+section+":"+encodeURIComponent(id);
const selectionKey=(section:ReviewSection)=>prefix+"current:"+section;
const event="shuomi:admin-review-demo-changed";
export const demoReviewLockName="shuomi:admin-review-demo-v1:write";
export async function withDemoReviewLock<T>(operation:()=>T|Promise<T>):Promise<T>{
 if(!navigator.locks?.request)throw Error("当前浏览器不支持安全的演示并发审核，请使用新版浏览器。");
 return navigator.locks.request(demoReviewLockName,{mode:"exclusive"},operation);
}
export function readDemoReviewHistory(section:ReviewSection,org:string,member:string):DemoReview[]{
 if(!scope(org,member))return [];
 const rows:DemoReview[]=[];
 try{for(let i=0;i<localStorage.length;i++){const storageKey=localStorage.key(i);if(!storageKey?.startsWith(prefix+section+":"))continue;const id=decodeURIComponent(storageKey.slice((prefix+section+":").length));const row=readDemoReview(section,org,member,id);if(row)rows.push(row)}}catch{/* retain valid rows */}
 return rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id));
}
export async function submitDemoReview(section:ReviewSection,org:string,member:string,persistLocal?:()=>void):Promise<DemoReview|null>{
 if(!scope(org,member)){persistLocal?.();return null}
 return withDemoReviewLock(()=>{
 const pending=readDemoReviewHistory(section,org,member).find(r=>r.status==="待审核");
 const existing=readDemoReview(section,org,member);
 if(pending){if(existing?.id===pending.id)return pending;throw Error("另一个标签页已有待审核申请，请在原申请页面查看进度。")}
 const now=new Date().toISOString(),id="DEMO-"+crypto.randomUUID();
 const row:DemoReview={schema:1,section,id,organizationId:org,memberId:member,status:"待审核",createdAt:now,updatedAt:now};
 localStorage.setItem(key(section,id),JSON.stringify(row));
 try{sessionStorage.setItem(selectionKey(section),id);persistLocal?.()}catch{localStorage.removeItem(key(section,id));if(existing)sessionStorage.setItem(selectionKey(section),existing.id);else sessionStorage.removeItem(selectionKey(section));throw Error("无法保存当前申请编号或资料")}
 window.dispatchEvent(new Event(event));return row;
 });
}
export function readDemoReview(section:ReviewSection,org:string,member:string,expectedId?:string):DemoReview|null{
 if(!scope(org,member))return null;
 try{const id=expectedId||sessionStorage.getItem(selectionKey(section));if(!id)return null;const r=JSON.parse(localStorage.getItem(key(section,id))||"null");return r?.schema===1&&r.section===section&&r.id===id&&r.organizationId===org&&r.memberId===member&&["待审核","已通过","未通过"].includes(r.status)?r:null}catch{return null}
}
export function useDemoReview(section:ReviewSection,org:string,member:string,expectedId?:string){
 const [row,setRow]=useState(()=>readDemoReview(section,org,member,expectedId));
 useEffect(()=>{const refresh=()=>setRow(readDemoReview(section,org,member,expectedId));const change=(e:StorageEvent)=>{if(e.key===null||e.key.startsWith(prefix))refresh()};refresh();window.addEventListener("storage",change);window.addEventListener(event,refresh);window.addEventListener("focus",refresh);return()=>{window.removeEventListener("storage",change);window.removeEventListener(event,refresh);window.removeEventListener("focus",refresh)}},[section,org,member,expectedId]);
 return row;
}
/** Keep the existing explicitly labeled client simulation and the admin queue consistent. */
export async function simulateDemoReviewDecision(section:ReviewSection,org:string,member:string,id:string,status:Exclude<ReviewStatus,"待审核">,reviewNote:string){
 return withDemoReviewLock(()=>{const row=readDemoReview(section,org,member,id);
 if(!row||row.status!=="待审核"||status==="未通过"&&!reviewNote.trim())return false;
 try{localStorage.setItem(key(section,id),JSON.stringify({...row,status,reviewNote:reviewNote.slice(0,500),updatedAt:new Date().toISOString()}));window.dispatchEvent(new Event(event));return true}catch{return false}});
}
export function reviewStage(row:DemoReview|null){return !row?"本地演示：待正式提交":row.status==="已通过"?"后台初审通过 · 待方案与报价确认":row.status==="未通过"?"后台初审未通过 · 可补充后重新提交":"已提交后台演示审核 · 等待处理"}
