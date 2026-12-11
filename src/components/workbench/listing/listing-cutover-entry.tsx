"use client";
import {createContext,useContext,useEffect,useState,type ReactNode} from "react";
import {ListingCutoverProvider} from "./listing-cutover-provider";
import {listingCutoverKey} from "./listing-cutover-guard";
import {wantsWorkbenchFixtures} from "../admin-eight-project-workspace";
import type {ListingScope} from "./listing-transaction-repository";

const MigrationAction=createContext<(()=>void)|null>(null);
/** Only an authorized legacy cutover entry can offer this action. */
export function useListingMigrationAction(){return useContext(MigrationAction)}

type Mode="legacy"|"confirm"|"resume"|"error";
function readMode(scope:ListingScope):Mode{
 if(typeof window==="undefined")return "legacy";
 try{
  const raw=localStorage.getItem(listingCutoverKey(scope));
  if(raw!==null){
   const marker=JSON.parse(raw);
   return marker?.state==="ready"?"resume":marker?.state==="pending"?"confirm":"error";
  }
  // Explicit opt-in for coordinated browser acceptance; never auto-migrate
  // an existing user's ledger merely because they navigated to a page.
  const query=new URLSearchParams(location.search);
  return query.get("listingRepository")==="1"?"confirm":"legacy";
 }catch{return "error"}
}
/** Static Pages shell entry. Keep legacy acceptance fixtures isolated.
 * A fenced scope can never fall back to legacy even after a reload. */
export function ListingCutoverEntry(props:ListingScope&{children:ReactNode;authorized?:boolean;offerMigration?:boolean}){
 if(props.authorized===false)return <>{props.children}</>;
 return <ScopedEntry key={JSON.stringify([props.organizationId,props.memberId])} {...props}/>;
}
function ScopedEntry({organizationId,memberId,children,offerMigration=false}:ListingScope&{children:ReactNode;offerMigration?:boolean}){
 const scope={organizationId,memberId};
 const [mode,setMode]=useState<Mode>(()=>readMode(scope));
 const [confirmed,setConfirmed]=useState(false);
 useEffect(()=>{
  const refresh=()=>{
   const next=readMode({organizationId,memberId});
   setMode(old=>old==="legacy"?next:next==="error"?"error":old==="error"?(next==="legacy"?"error":next):old==="confirm"&&next==="resume"?"resume":old);
  };
  window.addEventListener("storage",refresh);window.addEventListener("focus",refresh);window.addEventListener("pageshow",refresh);
  return()=>{window.removeEventListener("storage",refresh);window.removeEventListener("focus",refresh);window.removeEventListener("pageshow",refresh)};
 },[organizationId,memberId]);
 if(mode==="error")return <p role="alert">刊登迁移标记或浏览器存储无法核验，已停止进入旧账本。</p>;
 if(mode==="legacy")return <MigrationAction.Provider value={offerMigration&&!wantsWorkbenchFixtures(organizationId,memberId)?()=>setMode("confirm"):null}>{children}</MigrationAction.Provider>;
 if(wantsWorkbenchFixtures(organizationId,memberId))return <p role="alert">旧版专项演示数据与新版账本验收须使用独立浏览器环境。</p>;
 if(mode==="confirm"&&!confirmed)return <section aria-label="刊登账本切换" style={{padding:24,maxWidth:800}}>
  <h2>切换刊登账本</h2>
  <p>首次切换前，请在其他旧版页面保存工作并关闭所有其他硕米标签页。旧账本会保留；冲突记录须人工核对，迁移后不再使用旧写入入口。</p>
  <button type="button" onClick={()=>setConfirmed(true)}>已关闭其他页面，确认迁移</button>
 </section>;
 return <ListingCutoverProvider organizationId={organizationId} memberId={memberId} legacyTabsClosed={confirmed}>{children}</ListingCutoverProvider>;
}
