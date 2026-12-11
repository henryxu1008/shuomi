"use client";
import {useId,useRef,useState,useSyncExternalStore,type ReactNode} from "react";
import type {ListingPageRepository} from "./listing-repository-boundary";
import type {ListingConflict,ListingScope} from "./listing-transaction-repository";

function matchesScope(conflict:ListingConflict,scope:ListingScope){
 return conflict.key[0]===scope.organizationId&&conflict.key[1]===scope.memberId&&
  conflict.candidates.length>=2&&conflict.candidates.every(task=>task.organizationId===scope.organizationId&&task.memberId===scope.memberId&&task.id===conflict.key[2]);
}

/** Initial cutover is blocked until every unresolved historical record is
 * explicitly reviewed. Keep candidate sets intact in the repository. */
export function ListingConflictReviewGate({session,children}:{
 session:ListingPageRepository;children:ReactNode
}){
 const state=useSyncExternalStore(session.subscribe,session.getSnapshot,session.getSnapshot);
 if(state.status==="loading")return <p role="status">正在读取历史刊登冲突…</p>;
 if(state.status==="unmigrated")return <p role="alert">刊登账本尚未迁移，不能继续。</p>;
 if(state.status==="error")return <section role="alert"><p>{state.message}</p><button type="button" disabled={state.writing} onClick={()=>void session.refresh()}>重新读取账本</button></section>;
 const pending=state.data.conflicts.filter(row=>!row.resolution);
 if(!pending.length)return <>{children}</>;
 const scope=session.getScope();
 if(pending.some(row=>!matchesScope(row,scope)))return <p role="alert">历史冲突身份或候选记录异常，请停止操作并核查原账本。</p>;
 const first=pending[0];
 return <section aria-label="历史刊登冲突核对" style={{padding:"24px",maxWidth:1100,margin:"0 auto"}}>
  <h2>核对历史刊登记录</h2>
  <p role="status">剩余 {pending.length} 条待核对记录。请选择保留为当前业务记录的完整版本，其他原始候选仍会保存。全部核对前暂停进入业务页面。</p>
  <ConflictDecision key={JSON.stringify(first)} session={session} observed={first} writing={state.writing}/>
 </section>;
}
function ConflictDecision({session,observed,writing}:{session:ListingPageRepository;observed:ListingConflict;writing:boolean}){
 const radioName=useId();
 const [selected,setSelected]=useState<number|null>(null);
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const submitting=useRef(false);
 const [message,setMessage]=useState("");
 const [refreshRequired,setRefreshRequired]=useState(false);
 const resolve=async()=>{
  if(selected===null||!confirmed||writing||submitting.current||refreshRequired)return;
  submitting.current=true;setBusy(true);setMessage("");
  try{
   const state=session.getSnapshot();
   const current=state.status==="ready"?state.data.conflicts.find(row=>JSON.stringify(row.key)===JSON.stringify(observed.key)):undefined;
   if(state.status!=="ready"||state.writing||!current||current.resolution||JSON.stringify(current)!==JSON.stringify(observed)||!matchesScope(observed,session.getScope()))throw Error("历史冲突已变化，请重新核对");
   await session.resolve(structuredClone(observed),selected);
  }catch(error){
   setSelected(null);setConfirmed(false);setRefreshRequired(true);
   setMessage(error instanceof Error?error.message:"历史冲突处理失败");
   await session.refresh().catch(()=>{});
  }finally{submitting.current=false;setBusy(false)}
 };
 const refresh=async()=>{
  if(submitting.current||writing)return;
  setBusy(true);submitting.current=true;
  try{await session.refresh();const latest=session.getSnapshot();if(latest.status!=="ready")throw Error("账本尚未就绪");setRefreshRequired(false);setMessage("");setSelected(null);setConfirmed(false)}
  catch(error){setMessage(error instanceof Error?error.message:"重新读取失败")}
  finally{submitting.current=false;setBusy(false)}
 };
 return <div>
  <p>任务编号：<strong>{observed.key[2]}</strong></p>
  <fieldset disabled={busy||writing||refreshRequired} style={{border:"1px solid currentColor",borderRadius:8,padding:16}}>
   <legend>选择一个完整候选版本</legend>
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,280px),1fr))",gap:16}}>
    {observed.candidates.map((task,index)=><article key={index} style={{border:"1px solid currentColor",borderRadius:8,padding:12,minWidth:0}}>
     <label><input type="radio" name={radioName} checked={selected===index} onChange={()=>{setSelected(index);setConfirmed(false)}}/> 候选版本 {index+1}</label>
     <dl><dt>批次</dt><dd>{task.batchName}（{task.batchId}）</dd><dt>店铺</dt><dd>{task.storeName}（{task.storeId}）</dd><dt>业务状态</dt><dd>{task.status}</dd><dt>商品资料</dt><dd>{task.textEdits?.title??task.demoProduct?.optimizedName??task.productIds.join("、")}</dd><dt>模拟刊登状态</dt><dd>{task.demoSubmission?.listingStatus??"无回执"}</dd><dt>创建时间</dt><dd>{task.createdAt}</dd></dl>
     <details><summary>查看候选版本 {index+1} 完整原始记录</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:400,overflow:"auto"}}>{JSON.stringify(task,null,2)}</pre></details>
    </article>)}
   </div>
   <p><label><input type="checkbox" checked={confirmed} disabled={selected===null} onChange={event=>setConfirmed(event.target.checked)}/> 已核对完整候选记录，确认采用所选版本作为当前记录</label></p>
   <button type="button" disabled={selected===null||!confirmed||busy||writing||refreshRequired} onClick={()=>void resolve()}>确认采用所选版本</button>
  </fieldset>
  {message&&<p role="alert">{message}</p>}
  {refreshRequired&&<button type="button" disabled={busy||writing} onClick={()=>void refresh()}>重新读取冲突</button>}
  {busy&&<p role="status">正在核验刊登记录…</p>}
 </div>;
}
