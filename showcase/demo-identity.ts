"use client";
import {useCallback,useEffect,useState} from "react";
import {showcaseTenant as tenant} from "@/components/workbench/account/showcase-tenant";

export type DemoOrganization={id:string;name:string};
export type DemoIdentity={organizationId:string;memberId:string};
export type DemoMembership={organizationId:string;memberId:string;name:string;email:string;role:"管理员"|"子账号"};
export const colleagueId="SIM-COLLEAGUE-01";
export const demoOtherOrganizations:DemoOrganization[]=[
 {id:"SIM-ORG-COLLEAGUE-ADMIN",name:"模拟企业A（运营公司）"},
 {id:"SIM-ORG-COLLEAGUE-MEMBER",name:"模拟企业B（供应链公司）"},
 {id:"SIM-ORG-PERSONAL-01",name:"模拟个人工作室"},
 {id:"SIM-ORG-PERSONAL-02",name:"模拟个人创业团队"},
 {id:"SIM-ORG-PERSONAL-03",name:"模拟个人运营团队"}
];
export const colleagueOtherMemberships:DemoMembership[]=[
 {organizationId:demoOtherOrganizations[0].id,memberId:colleagueId,name:"模拟同事01",email:"colleague01@example.test",role:"管理员"},
 {organizationId:demoOtherOrganizations[1].id,memberId:colleagueId,name:"模拟同事01",email:"colleague01@example.test",role:"子账号"},
 {organizationId:demoOtherOrganizations[2].id,memberId:"SIM-COLLEAGUE-02",name:"模拟同事02",email:"colleague02@example.test",role:"管理员"},
 {organizationId:demoOtherOrganizations[3].id,memberId:"SIM-COLLEAGUE-03",name:"模拟同事03",email:"colleague03@example.test",role:"管理员"},
 {organizationId:demoOtherOrganizations[4].id,memberId:"SIM-COLLEAGUE-03",name:"模拟同事03",email:"colleague03@example.test",role:"管理员"}
];
const KEY="shuomi-showcase-active-identity-v1";
const ORGS="shuomi-showcase-organizations-v1";
export const initialIdentity:DemoIdentity={organizationId:tenant.id,memberId:"admin"};
const primary:DemoOrganization={id:tenant.id,name:tenant.name};
const validMembership=(identity:DemoIdentity)=>identity.organizationId===tenant.id||colleagueOtherMemberships.some(m=>m.organizationId===identity.organizationId&&m.memberId===identity.memberId);
export function getDemoMembership(identity:DemoIdentity):DemoMembership|null{
 return colleagueOtherMemberships.find(m=>m.organizationId===identity.organizationId&&m.memberId===identity.memberId)||null;
}
const safeOrgs=(items:unknown):DemoOrganization[]=>{
 const extra=Array.isArray(items)?items.filter((o):o is DemoOrganization=>!!o&&typeof o.id==="string"&&o.id.startsWith("SIM-ORG-")&&typeof o.name==="string"&&o.name.trim().length>0).slice(0,8):[];
 return [primary,...demoOtherOrganizations,...extra.filter(o=>!demoOtherOrganizations.some(d=>d.id===o.id))];
};
export function useDemoIdentity(){
 const [identity,setIdentity]=useState<DemoIdentity>(initialIdentity);
 const [organizations,setOrganizations]=useState<DemoOrganization[]>(safeOrgs(null));
 useEffect(()=>{
  try{
   const orgs=safeOrgs(JSON.parse(localStorage.getItem(ORGS)||"null"));
   const selected=JSON.parse(sessionStorage.getItem(KEY)||"null") as Partial<DemoIdentity>|null;
   setOrganizations(orgs);
   if(selected&&typeof selected.organizationId==="string"&&typeof selected.memberId==="string"
    &&orgs.some(o=>o.id===selected.organizationId)
    &&validMembership({organizationId:selected.organizationId,memberId:selected.memberId})){
    setIdentity({organizationId:selected.organizationId,memberId:selected.memberId});
   }
  }catch{/* Keep the built-in demo identity. */}
 },[]);
 const switchIdentity=useCallback((next:DemoIdentity)=>{
  if(!validMembership(next))return;
  setIdentity(next);
  try{sessionStorage.setItem(KEY,JSON.stringify(next))}catch{}
 },[]);
 return {identity,organizations,switchIdentity};
}

/** The external demo organization has a single, explicitly scoped mock
 * certification request shared with the existing admin review screen.
 * Never use this local fixture as production certification or authorization. */
const reviewPrefix="shuomi:admin-review-demo-v1:verify:";
const reviewFixtures:Record<string,{id:string;applicant:string}>={
 "SIM-ORG-COLLEAGUE-ADMIN":{id:"DEMO-VERIFY-ORG-A-01",applicant:"SIM-COLLEAGUE-01"},
 "SIM-ORG-COLLEAGUE-MEMBER":{id:"DEMO-VERIFY-ORG-B-01",applicant:"SIM-ORG-B-APPLICANT"},
 "SIM-ORG-PERSONAL-01":{id:"DEMO-VERIFY-PERSONAL-01",applicant:"SIM-COLLEAGUE-02"},
 "SIM-ORG-PERSONAL-03":{id:"DEMO-VERIFY-PERSONAL-03",applicant:"SIM-COLLEAGUE-03"}
};
function readExternalCertification(identity:DemoIdentity):string{
 if(!getDemoMembership(identity))return "";
 if(identity.organizationId==="SIM-ORG-PERSONAL-02")return "未认证（演示）";
 const fixture=reviewFixtures[identity.organizationId];if(!fixture)return "待核实";
 try{
  const r=JSON.parse(localStorage.getItem(reviewPrefix+fixture.id)||"null");
  if(r?.schema!==1||r.id!==fixture.id||r.section!=="verify"||r.organizationId!==identity.organizationId||r.memberId!==fixture.applicant)return "待核实";
  return r.status==="待审核"?"待审核（演示）":r.status==="已通过"?"已认证（演示）":r.status==="未通过"?"审核未通过（演示）":"待核实";
 }catch{return "待核实"}
}
export function useExternalCertification(identity:DemoIdentity){
 const [status,setStatus]=useState("");
 useEffect(()=>{
  const refresh=()=>setStatus(readExternalCertification(identity));
  refresh();
  const onStorage=(event:StorageEvent)=>{if(event.key===null||event.key===reviewPrefix+reviewFixtures[identity.organizationId]?.id)refresh()};
  window.addEventListener("storage",onStorage);window.addEventListener("focus",refresh);
  return()=>{window.removeEventListener("storage",onStorage);window.removeEventListener("focus",refresh)};
 },[identity.organizationId,identity.memberId]);
 return status;
}
