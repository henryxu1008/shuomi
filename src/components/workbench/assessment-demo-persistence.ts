"use client";
import {assessmentDemoPrefix,initializeAssessmentDemoSuite} from "./assessment-demo-suite";
import {rebuiltSuiteKey} from "./showcase-suite-reset-2026";

/** Browser-local persistence of this acceptance suite only, not business or other tenant data. */
const scope="SM-ENT-000001:admin";
export const assessmentDemoStorageKey="shuomi-assessment-demo-v11-durable:"+scope;
const initialized=assessmentDemoPrefix+"initialized:"+scope;
const collectionKeys={
 projects:"shuomi-preview-projects-clean-v1:"+scope,
 tasks:"shuomi-task-center-clean-v1:"+scope,
 knowledge:"shuomi-showcase-knowledge-groups-clean-v1:"+scope,
 skills:"shuomi-preview-personal-skills-clean-v1",
 reports:"shuomi-reports-clean-v1:"+scope
} as const;
type Collection=keyof typeof collectionKeys;
type Row={id:string;projectId?:string;[key:string]:unknown};
type Collections=Record<Collection,Row[]>;
type Snapshot={version:1;collections:Collections};
const names=Object.keys(collectionKeys) as Collection[];
const container=(name:Collection)=>name==="knowledge"?"items":name==="reports"?"reports":null;
const empty=(name:Collection)=>container(name)?{groups:[],[container(name)!]:[] }:[];
function parseCollection(name:Collection){
 const raw=sessionStorage.getItem(collectionKeys[name]);
 const value=raw===null?empty(name):JSON.parse(raw);
 const field=container(name),rows=field?value?.[field]:value;
 if(!Array.isArray(rows))throw Error("演示工作台数据格式异常，未覆盖已有记录。");
 return {value,rows:rows as Row[]};
}
function belongs(row:Row){return Boolean(row&&typeof row.id==="string"&&(row.id.startsWith(assessmentDemoPrefix)||row.projectId?.startsWith(assessmentDemoPrefix)));}
function currentCollections():Collections{
 return Object.fromEntries(names.map(name=>[name,parseCollection(name).rows.filter(belongs)])) as Collections;
}
function readDurable():Snapshot|null{
 const raw=localStorage.getItem(assessmentDemoStorageKey);
 if(raw===null)return null;
 const value=JSON.parse(raw) as Snapshot;
 if(value?.version!==1||!names.every(name=>Array.isArray(value.collections?.[name])&&value.collections[name].every(belongs)))throw Error("演示记录备份格式异常，未覆盖原数据。");
 return value;
}
function restore(snapshot:Snapshot){
 const next=names.map(name=>{
  const {value,rows}=parseCollection(name),field=container(name);
  const ids=new Set(rows.map(row=>row.id));
  const merged=[...rows,...snapshot.collections[name].filter(row=>!ids.has(row.id))];
  return [collectionKeys[name],JSON.stringify(field?{...value,[field]:merged}:merged)] as const;
 });
 for(const [key,value] of next)sessionStorage.setItem(key,value);
 sessionStorage.setItem(initialized,"done");
}
/** New sessions must not replay the old destructive empty-workspace migration. */
function prepareMarkers(){
 const reset="shuomi-ai-showcase-empty-v10:"+scope;
 if(sessionStorage.getItem(reset)==="done")return;
 for(const name of names)if(sessionStorage.getItem(collectionKeys[name])===null)sessionStorage.setItem(collectionKeys[name],JSON.stringify(empty(name)));
 for(const key of ["shuomi-project-multi-state-fixtures-v1:"+scope,"shuomi-project-final-acceptance-fixtures-v3:"+scope,"shuomi-ai-workbench-verified-reset-v8:"+scope,"shuomi-independent-archive-repair-v9:"+scope,rebuiltSuiteKey("SM-ENT-000001","admin"),reset])sessionStorage.setItem(key,"done");
}
/** Apply only changes made in this session, never replace an entire newer tab's snapshot. */
function mergeChanges(base:Collections,next:Collections,latest:Collections):Collections{
 return Object.fromEntries(names.map(name=>{
  const old=new Map(base[name].map(row=>[row.id,row])),now=new Map(next[name].map(row=>[row.id,row])),out=new Map(latest[name].map(row=>[row.id,row]));
  for(const [id,row] of old){if(!now.has(id)&&JSON.stringify(out.get(id))===JSON.stringify(row))out.delete(id);}
  for(const [id,row] of now){if(JSON.stringify(old.get(id))!==JSON.stringify(row)&&(JSON.stringify(out.get(id))===JSON.stringify(old.get(id))||JSON.stringify(out.get(id))===JSON.stringify(row)))out.set(id,row);}
  return [name,[...out.values()]];
 })) as Collections;
}
/** Called before the admin's workbench mounts. A durable empty snapshot means
 * the suite was already initialized and subsequently deleted; do not reseed it. */
export function prepareAssessmentDemoWorkspace(org:string,member:string):()=>void{
 if(org!=="SM-ENT-000001"||member!=="admin")return ()=>{};
 prepareMarkers();
 let durable:Snapshot|null=null;
 try{durable=readDurable()}catch(error){console.warn("演示记录备份读取失败",error);return ()=>{};}
 if(sessionStorage.getItem(initialized)!=="done"){
  if(durable)restore(durable);
  else {
   // Recover the earlier manual initializer's rows without making duplicates.
   if(currentCollections().projects.length)sessionStorage.setItem(initialized,"done");
   else initializeAssessmentDemoSuite(org,member);
  }
 }
 let observed=currentCollections();
 if(!durable)try{localStorage.setItem(assessmentDemoStorageKey,JSON.stringify({version:1,collections:observed}))}catch(error){console.warn("演示记录持久保存失败",error);}
 const persist=()=>{
  if(sessionStorage.getItem(initialized)!=="done")return;
  try{
   const next=currentCollections();
   if(JSON.stringify(next)===JSON.stringify(observed))return;
   const latest=readDurable();
   const merged=latest?mergeChanges(observed,next,latest.collections):next;
   localStorage.setItem(assessmentDemoStorageKey,JSON.stringify({version:1,collections:merged}));
   observed=next;
  }catch(error){console.warn("演示记录持久保存失败",error);}
 };
 const events=["shuomi-projects-changed","shuomi-project-tasks-changed","shuomi-knowledge-changed","shuomi-skills-changed","shuomi-reports-changed","hashchange","pagehide"];
 events.forEach(event=>window.addEventListener(event,persist));
 document.addEventListener("visibilitychange",persist);
 return ()=>{persist();events.forEach(event=>window.removeEventListener(event,persist));document.removeEventListener("visibilitychange",persist);};
}
