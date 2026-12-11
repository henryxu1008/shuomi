"use client";

import {useState,useSyncExternalStore,useRef} from "react";
import {changeProjectListing,projectListingRecords,projectListingProducts,projectListingStores,prepareProjectListingChange,prepareProjectListingDrafts,createProjectListingDrafts,type ProjectListingAction} from "./listing/project-listing-handoff";
import {useListingRepositoryBoundary,type ListingPageRepository} from "./listing/listing-repository-boundary";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";

type Props={org:string;member:string;projectId:string;ready:boolean};
export function ProjectListingHandoff(props:Props){
 const boundary=useListingRepositoryBoundary();
 const key=JSON.stringify([props.org,props.member,props.projectId]);
 if(!boundary)return <LegacyProjectListing key={key} {...props}/>;
 if(boundary.status==="loading")return <p role="status">正在读取刊登账本…</p>;
 if(boundary.status==="error")return <p role="alert">{boundary.message}</p>;
 const scope=boundary.session.getScope();
 if(scope.organizationId!==props.org||scope.memberId!==props.member)return <p role="alert">刊登账本身份不一致，不能操作。</p>;
 return <RepositoryProjectListing key={key} {...props} session={boundary.session}/>;
}

function LegacyProjectListing(props:Props){
 const [,refresh]=useState(0);
 const records=projectListingRecords(props.org,props.member,props.projectId);
 const products=projectListingProducts(props.org,props.member,props.projectId);
 return <ProjectListingGroup {...props} records={records} products={products} create={async(storeId,productIds)=>{
  createProjectListingDrafts(props.org,props.member,props.projectId,storeId,productIds);
  refresh(n=>n+1);
 }} run={async(action,storeId,productId)=>{
  changeProjectListing(props.org,props.member,props.projectId,storeId,action,productId);
  refresh(n=>n+1);
 }}/>;
}
function RepositoryProjectListing({session,...props}:Props&{session:ListingPageRepository}){
 const state=useSyncExternalStore(session.subscribe,session.getSnapshot,session.getSnapshot);
 if(state.status==="loading")return <p role="status">正在读取刊登账本…</p>;
 if(state.status==="unmigrated")return <p role="alert">刊登账本尚未迁移，不能创建任务。</p>;
 if(state.status==="error")return <p role="alert">{state.message}</p>;
 const allTasks=state.data.records.map(row=>row.task);
 const products=projectListingProducts(props.org,props.member,props.projectId,allTasks);
 const observed=state.data.records.filter(row=>row.task.projectHandoff?.projectId===props.projectId);
 const ids=new Set([...products.map(product=>product.id),...observed.map(row=>row.task.id)]);
 if(state.data.conflicts.some(row=>!row.resolution&&(ids.has(row.key[2])||row.candidates.some(task=>task.projectHandoff?.projectId===props.projectId))))return <p role="alert">原项目刊登记录存在历史冲突，请先核对。</p>;
 if(observed.some(row=>row.key[2]!==row.task.id||row.task.productIds.length!==1)||products.some(product=>state.data.records.some(row=>row.key[2]===product.id&&row.task.projectHandoff?.projectId!==props.projectId)))return <p role="alert">原项目刊登记录不一致，不能操作。</p>;
 return <ProjectListingGroup {...props} records={observed.map(row=>row.task)} products={products} disabled={state.writing} create={async(storeId,productIds)=>{
  const drafts=prepareProjectListingDrafts(props.org,props.member,props.projectId,storeId,productIds,allTasks);
  await session.commit(drafts.map(task=>({task,expectedVersion:null})));
 }} run={async(action,storeId,productId)=>{
  const product=products.find(item=>item.productId===productId);
  if(!product)throw Error("原商品成果无法核验");
  const record=observed.find(row=>row.key[2]===product.id);
  const prior=record?.task;
  const next=prepareProjectListingChange(props.org,props.member,props.projectId,storeId,action,prior,allTasks,productId);
  if(next!==prior)await session.commit([{task:next,expectedVersion:record?.version??null}]);
  else await session.refresh();
 }}/>;
}
type ProductOption={id:string;productId:string;title:string};
function ProjectListingGroup({records,products,run,create,disabled=false,...props}:Props&{
 records:ShowcaseUploadTask[];products:ProductOption[];disabled?:boolean;
 create:(storeId:string,productIds:readonly string[])=>Promise<void>;
 run:(action:ProjectListingAction,storeId:string,productId:string)=>Promise<void>
}){
 const items=products.map(product=>({...product,record:records.find(row=>row.id===product.id)}));
 const [storeId,setStoreId]=useState("");
 const [selected,setSelected]=useState<string[]>([]);
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const pending=useRef(false);
 const missing=items.filter(item=>!item.record);
 const chosen=missing.filter(item=>selected.includes(item.id));
 const createSelected=async()=>{
  if(disabled||pending.current||!storeId||!chosen.length)return;
  pending.current=true;setBusy(true);setNotice("");
  try{await create(storeId,chosen.map(item=>item.productId));setSelected([]);}
  catch(error){setNotice(error instanceof Error?error.message:"本地草稿未保存。");}
  finally{pending.current=false;setBusy(false);}
 };
 const history=records.filter(row=>!products.some(product=>product.id===row.id));
 return <section aria-label="原商品模拟刊登">
  <h4>原商品模拟刊登</h4>
  <p>仅核对原项目的演示资料，不校验平台规则，不调用 SHEIN，也不会上架。</p>
  {!items.length&&!history.length?<p>先完成原商品资料、标题采用和 SKU 图片策划。</p>:null}
  {props.ready&&missing.length>0?<fieldset disabled={disabled||busy}>
   <legend>选择待刊登商品</legend>
   {missing.map(item=><label key={item.id}><input type="checkbox" checked={selected.includes(item.id)} onChange={event=>setSelected(old=>event.target.checked?[...new Set([...old,item.id])]:old.filter(id=>id!==item.id))}/>{item.title}</label>)}
   <label>SHEIN 演示店铺<select value={storeId} onChange={event=>setStoreId(event.target.value)}><option value="">请选择店铺</option>{projectListingStores(props.org,props.member).map(store=><option key={store.id} value={store.id}>{store.name}</option>)}</select></label>
   <button type="button" disabled={!storeId||!chosen.length||disabled||busy} onClick={()=>void createSelected()}>建立本地刊登草稿</button>
  </fieldset>:null}
  {notice?<p role="alert">{notice}</p>:null}
  {items.filter(item=>item.record).map(item=><ProjectListingControls key={item.id} {...props} title={item.title} record={item.record} disabled={disabled} run={(action,storeId)=>run(action,storeId,item.productId)}/>)}
  {history.map(row=><ProjectListingControls key={row.id} {...props} ready={false} title={row.productIds.join("、")} record={row} disabled run={async()=>{throw Error("原商品成果无法核验")}}/>)}
 </section>;
}

function ProjectListingControls({ready,record,title,disabled=false,run}:Props&{
 title:string;record?:ShowcaseUploadTask;disabled?:boolean;run:(action:ProjectListingAction,storeId:string)=>Promise<void>
}){
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const pending=useRef(false);
 const act=async(action:ProjectListingAction)=>{
  if(disabled||pending.current)return;
  pending.current=true;setBusy(true);setNotice("");
  try{if(!record)throw Error("原刊登记录不存在");await run(action,record.storeId);}
  catch(error){setNotice(error instanceof Error?error.message:"本地模拟刊登没有完成。");}
  finally{pending.current=false;setBusy(false);}
 };
 const blocked=busy||disabled;
 return <article aria-label={title}>
  <h5>{title}</h5>
  {record?.projectHandoff&&<dl>
   <dt>商品与版本</dt><dd>{record.productIds[0]} · {record.projectHandoff.sourceVersion}</dd>
   <dt>采用标题</dt><dd>{record.projectHandoff.titleApproval.value}</dd>
   <dt>原报价</dt><dd>{record.projectHandoff.sourcePrice}</dd>
   <dt>SKU 与原图</dt>{record.projectHandoff.skuImages.map(image=><dd key={image.sku}>{image.sku} · {image.url}</dd>)}
   <dt>演示店铺</dt><dd>{record.storeName}</dd>
  </dl>}
  {record?.demoSubmission?.externalReceiptId===null&&record.demoSubmission.simulatedReceiptId?
   <p role="status">原项目的本地模拟回执：{record.demoSubmission.simulatedReceiptId}（未上架）</p>:
   !ready?<p>先完成原商品资料、标题采用和 SKU 图片策划。</p>:
   !record?null:
   record.status==="待审核"?<button type="button" disabled={blocked} onClick={()=>void act("review")}>确认本地刊登资料</button>:
   record.status==="待平台提交"?<button type="button" disabled={blocked} onClick={()=>void act("submit")}>确认模拟提交（不发布）</button>:null}
  {busy?<p role="status">正在保存刊登记录…</p>:null}
  {notice?<p role="alert">{notice}</p>:null}
 </article>;
}
