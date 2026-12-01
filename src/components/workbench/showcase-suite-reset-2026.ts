"use client";

/**
 * Explicit one-time empty reset for the five administrator showcase domains.
 * Never touches stores, orders, products, batches, POD assets, accounts or billing.
 * Official knowledge/skill catalogs remain product templates, not user records.
 */
export const REBUILT_SUITE_PREFIX="shuomi:five-module-empty-reset-v4:";
export const rebuiltSuiteKey=(org:string,member:string)=>REBUILT_SUITE_PREFIX+org+":"+member;
const ORG="SM-ENT-000001",MEMBER="admin";
export function ensureRebuiltDemoSuite(org:string,member:string):boolean{
 if(org!==ORG||member!==MEMBER||typeof sessionStorage==="undefined")return false;
 const marker=rebuiltSuiteKey(org,member);
 if(["done","building"].includes(sessionStorage.getItem(marker)||""))return false;
 sessionStorage.setItem(marker,"building");
 try{
  const scope=encodeURIComponent(org)+":"+encodeURIComponent(member);
  // Each scope is overwritten with a real empty value, not merely removed,
  // so old seeders and unscoped fallbacks cannot repopulate a cleared page.
  sessionStorage.setItem("shuomi-preview-projects-clean-v1:"+scope,"[]");
  sessionStorage.setItem("shuomi-task-center-clean-v1:"+org+":"+member,"[]");
  sessionStorage.removeItem("shuomi-task-center-clean-v1");
  sessionStorage.setItem("shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member,JSON.stringify({groups:[],items:[]}));
  sessionStorage.setItem("shuomi-preview-personal-skills-clean-v1","[]");
  sessionStorage.setItem("shuomi-preview-enabled-skills-clean-v1","[]");
  sessionStorage.setItem("shuomi-preview-skill-groups-clean-v1:"+scope,JSON.stringify({groups:[],assignments:{}}));
  sessionStorage.setItem("shuomi-reports-clean-v1:"+scope,JSON.stringify({groups:[],reports:[]}));
  sessionStorage.setItem("shuomi-preview-project-groups-clean-v1","[]");
  // Legacy demo initialization markers: keep them satisfied to avoid reseeding.
  sessionStorage.setItem("shuomi-project-multi-state-fixtures-v1:"+org+":"+member,"done");
  sessionStorage.setItem("shuomi-project-final-acceptance-fixtures-v3:"+org+":"+member,"done");
  sessionStorage.setItem(marker,"done");
  window.dispatchEvent(new CustomEvent("shuomi-project-tasks-changed",{detail:{organizationId:org,memberId:member}}));
  window.dispatchEvent(new CustomEvent("shuomi-reports-changed"));
  window.dispatchEvent(new CustomEvent("shuomi-skills-changed",{detail:{organizationId:org,memberId:member}}));
  return true;
 }catch(error){sessionStorage.removeItem(marker);throw error}
}
