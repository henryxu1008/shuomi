"use client";
import {useEffect,useState,type ReactNode} from "react";
import {ListingRepositoryBoundary} from "./listing-repository-boundary";
import {ListingConflictReviewGate} from "./listing-conflict-review";
import {openCutoverListingSession} from "./listing-cutover-controller";
import type {ListingRepositorySession} from "./listing-repository-session";
import type {ListingScope} from "./listing-transaction-repository";

type State={status:"loading"}|{status:"error";message:string}|{status:"active";session:ListingRepositorySession};
/** Mount only in a coordinated cutover shell, never around active legacy
 * writers. Scope-key remount prevents a previous identity from rendering. */
export function ListingCutoverProvider(props:ListingScope&{legacyTabsClosed:boolean;children:ReactNode}){
 return <ScopedCutover key={JSON.stringify([props.organizationId,props.memberId])} {...props}/>;
}
function ScopedCutover({organizationId,memberId,legacyTabsClosed,children}:ListingScope&{legacyTabsClosed:boolean;children:ReactNode}){
 const [state,setState]=useState<State>({status:"loading"});
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  const abort=new AbortController();
  let session:ListingRepositorySession|undefined;
  setState({status:"loading"});
  void openCutoverListingSession({organizationId,memberId},{legacyTabsClosed,signal:abort.signal}).then(value=>{
   if(abort.signal.aborted){value.dispose();return;}
   session=value;setState({status:"active",session:value});
  },error=>{
   if(!abort.signal.aborted)setState({status:"error",message:error instanceof Error?error.message:String(error)});
  });
  return()=>{abort.abort();session?.dispose()};
 },[organizationId,memberId,legacyTabsClosed,attempt]);
 if(state.status==="loading")return <p role="status">正在核验并迁移刊登账本…</p>;
 if(state.status==="error")return <section role="alert"><p>{state.message}</p><p>原始账本保留；不会回退至旧写入模式。</p><button type="button" onClick={()=>setAttempt(n=>n+1)}>重新核验</button></section>;
 return <ListingRepositoryBoundary value={state}><ListingConflictReviewGate session={state.session}>{children}</ListingConflictReviewGate></ListingRepositoryBoundary>;
}
