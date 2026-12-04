"use client";
import {useEffect,useState} from "react";
export const adminDemoCatalogKey="shuomi-admin-public-catalog-v1";
export type AdminDemoRelease={id:string;section:string;name:string;description:string;fields:string[];version:number};
type Catalog={entries?:unknown[];schema?:number};
function readCatalog():unknown[]{try{const data:Catalog=JSON.parse(localStorage.getItem(adminDemoCatalogKey)||"null");return data?.schema===1&&Array.isArray(data.entries)?data.entries:[]}catch{return []}}
export function readAdminDemoReleases(section:string):AdminDemoRelease[]{
 const result:AdminDemoRelease[]=[];
 for(const entry of readCatalog().slice(0,1000)){
  if(!entry||typeof entry!=="object")continue;
  const e=entry as Record<string,unknown>;
  if(e.section!==section||e.active!==true||typeof e.id!=="string"||!e.current||typeof e.current!=="object")continue;
  const v=e.current as Record<string,unknown>;
  if(v.id!==e.id||v.section!==section||typeof v.name!=="string"||!v.name.trim()||typeof v.description!=="string"||typeof v.version!=="number"||!Number.isSafeInteger(v.version)||v.version<1)continue;
  result.push({id:e.id,section,name:v.name.slice(0,100),description:v.description.slice(0,1000),fields:Array.isArray(v.fields)?v.fields.slice(0,3).map(x=>typeof x==="string"?x.slice(0,200):""):[],version:v.version});
 }
 return result;
}
export function adminDemoManaged(section:string,id:string){return readCatalog().some(x=>Boolean(x&&typeof x==="object"&&"section" in x&&x.section===section&&"id" in x&&x.id===id))}
export function useAdminDemoReleases(section:string){
 const [items,setItems]=useState<AdminDemoRelease[]>([]);
 useEffect(()=>{const refresh=()=>setItems(readAdminDemoReleases(section));const storage=(e:StorageEvent)=>{if(e.key===adminDemoCatalogKey||e.key===null)refresh()};refresh();window.addEventListener("storage",storage);window.addEventListener("focus",refresh);return()=>{window.removeEventListener("storage",storage);window.removeEventListener("focus",refresh)}},[section]);
 return items;
}
export const adminDemoVersionName=(x:AdminDemoRelease)=>x.name+" · V"+x.version;
