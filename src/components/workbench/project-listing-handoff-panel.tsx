"use client";

import {useState} from "react";
import {changeProjectListing,projectListingRecord,projectListingStores} from "./listing/project-listing-handoff";

export function ProjectListingHandoff({org,member,projectId,ready}:{org:string;member:string;projectId:string;ready:boolean}){
 const [storeId,setStoreId]=useState("");
 const [notice,setNotice]=useState("");
 const [,refresh]=useState(0);
 const record=projectListingRecord(org,member,projectId);
 const stores=ready?projectListingStores(org,member):[];
 const act=(action:"create"|"review"|"submit")=>{
  try{changeProjectListing(org,member,projectId,record?.storeId??storeId,action);refresh(n=>n+1);setNotice("");}
  catch(error){setNotice(error instanceof Error?error.message:"本地模拟刊登没有完成。");}
 };
 return <section aria-label="原商品模拟刊登">
  <h4>原商品模拟刊登</h4>
  <p>仅核对原项目的演示资料，不校验平台规则，不调用 SHEIN，也不会上架。</p>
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
   !record?<><label>SHEIN 演示店铺<select value={storeId} onChange={event=>setStoreId(event.target.value)}>
    <option value="">请选择店铺</option>{stores.map(store=><option key={store.id} value={store.id}>{store.name}</option>)}
   </select></label>{stores.length===0?<p>当前没有可用的 SHEIN 演示店铺。</p>:null}
   <button type="button" disabled={!storeId} onClick={()=>act("create")}>建立本地刊登草稿</button></>:
   record.status==="待审核"?<button type="button" onClick={()=>act("review")}>确认本地刊登资料</button>:
   record.status==="待平台提交"?<button type="button" onClick={()=>act("submit")}>确认模拟提交（不发布）</button>:null}
  {notice?<p role="alert">{notice}</p>:null}
 </section>;
}