"use client";
import {createContext,useContext,useMemo,useSyncExternalStore,type ReactNode} from "react";
import type {ShowcaseUploadTask} from "./showcase-upload-tasks";
import type {ListingRepositorySession} from "./listing-repository-session";

/** Only a coordinated cutover owner may provide a session. Absence means
 * legacy mode; an unavailable migrated session must not fall back to legacy.
 * No application-wide provider is enabled until all callers are migrated. */
export type ListingPageRepository=Pick<ListingRepositorySession,"getScope"|"getSnapshot"|"subscribe"|"refresh"|"commit"|"resolve">;
type Boundary={status:"loading"}|{status:"error";message:string}|{status:"active";session:ListingPageRepository};
const Context=createContext<Boundary|null>(null);
export function ListingRepositoryBoundary({value,children}:{value:Boundary;children:ReactNode}){
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useListingRepositoryBoundary=()=>useContext(Context);

/** A read-only consumer must distinguish an absent provider (legacy mode)
 * from an unavailable or mismatched migrated repository. Never fall back
 * to browser legacy records after the cutover. */
export function ListingRepositoryReadBoundary({organizationId,memberId,children}:{organizationId:string;memberId:string;children:(tasks:readonly ShowcaseUploadTask[]|undefined)=>ReactNode}){
 const boundary=useListingRepositoryBoundary();
 if(!boundary)return <>{children(undefined)}</>;
 if(boundary.status==="loading")return <p role="status">正在读取刊登账本…</p>;
 if(boundary.status==="error")return <p role="alert">{boundary.message}</p>;
 const scope=boundary.session.getScope();
 if(scope.organizationId!==organizationId||scope.memberId!==memberId)return <p role="alert">刊登账本身份不一致。</p>;
 return <RepositoryRead session={boundary.session} children={children}/>;
}
function RepositoryRead({session,children}:{session:ListingPageRepository;children:(tasks:readonly ShowcaseUploadTask[])=>ReactNode}){
 const state=useSyncExternalStore(session.subscribe,session.getSnapshot,session.getSnapshot);
 const records=state.status==="ready"?state.data.records:undefined;
 const tasks=useMemo(()=>records?.map(record=>record.task)??[],[records]);
 if(state.status==="loading")return <p role="status">正在读取刊登账本…</p>;
 if(state.status==="unmigrated")return <p role="alert">刊登账本尚未迁移，不能读取优化版本。</p>;
 if(state.status==="error")return <p role="alert">{state.message}</p>;
 return <>{state.data.conflicts.some(row=>!row.resolution)?<p role="alert">存在待处理的历史刊登冲突，冲突记录不参与优化版本统计。</p>:null}{children(tasks)}</>;
}
