"use client";
import {useEffect,useState} from "react";
import {demoStoreServiceActive,type DemoStoreBinding} from "../store-binding-demo";
import css from "./showcase-store-center.module.css";

/** Shared store selection; callers provide only stores in the current account's authorized scope. */
export function ShowcaseStorePicker({stores,selectedId,title="选择店铺",allowAll=false,allDescription="查看当前账号有权限的全部店铺",onSelect,onClose}:{stores:DemoStoreBinding[];selectedId?:string;title?:string;allowAll?:boolean;allDescription?:string;onSelect:(id:string)=>void;onClose:()=>void}){
 const [storePickerSearch,setStorePickerSearch]=useState("");
 const [storePickerAdvanced,setStorePickerAdvanced]=useState(false);
 const [storePickerRegion,setStorePickerRegion]=useState("全部站点");
 const [storePickerStatus,setStorePickerStatus]=useState("全部状态");
 const [storePickerPage,setStorePickerPage]=useState(1);
 const storePickerRegions=[...new Set(stores.map(x=>x.region))];
 const storePickerMatches=stores.filter(x=>
  (!storePickerSearch.trim()||[x.name,x.platformStoreId,x.region,x.owner].join(" ").toLowerCase().includes(storePickerSearch.trim().toLowerCase()))&&
  (storePickerRegion==="全部站点"||x.region===storePickerRegion)&&
  (storePickerStatus==="全部状态"||storePickerStatus==="连接异常"&&Boolean(x.connectionIssue)||storePickerStatus==="服务已到期"&&!demoStoreServiceActive(x)||storePickerStatus==="服务有效"&&demoStoreServiceActive(x)&&!x.connectionIssue)
 );
 const storePickerPageCount=Math.max(1,Math.ceil(storePickerMatches.length/6));
 const storePickerCurrentPage=Math.min(storePickerPage,storePickerPageCount);
 const storePickerRows=storePickerMatches.slice((storePickerCurrentPage-1)*6,storePickerCurrentPage*6);
 useEffect(()=>{const close=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();onClose()}};document.addEventListener("keydown",close);return()=>document.removeEventListener("keydown",close)},[onClose]);
 return <div className={css.productPickerBackdrop} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
      <section className={css.productPickerDialog} role="dialog" aria-modal="true" aria-label="选择已绑定店铺">
       <header><div><h2>{title}</h2><p>只显示当前企业及账号有权限的已绑定店铺 · 共 {stores.length} 家</p></div><button type="button" onClick={()=>onClose()}>关闭</button></header>
       <div className={css.productPickerSearch}>
        <input autoFocus aria-label="搜索店铺名称或平台 ID" placeholder="搜索店铺名称、负责人、站点或平台 ID" value={storePickerSearch} onChange={e=>{setStorePickerSearch(e.target.value);setStorePickerPage(1)}}/>
        <button type="button" aria-expanded={storePickerAdvanced} onClick={()=>setStorePickerAdvanced(x=>!x)}>筛选{storePickerAdvanced?"（收起）":""}</button>
        <button type="button" onClick={()=>{setStorePickerSearch("");setStorePickerRegion("全部站点");setStorePickerStatus("全部状态");setStorePickerPage(1)}}>重置</button>
       </div>
       {storePickerAdvanced?<div className={css.productPickerFilters}>
        <label>站点<select value={storePickerRegion} onChange={e=>{setStorePickerRegion(e.target.value);setStorePickerPage(1)}}><option>全部站点</option>{storePickerRegions.map(region=><option key={region}>{region}</option>)}</select></label>
        <label>状态<select value={storePickerStatus} onChange={e=>{setStorePickerStatus(e.target.value);setStorePickerPage(1)}}><option>全部状态</option><option>服务有效</option><option>连接异常</option><option>服务已到期</option></select></label>
       </div>:null}
       <div className={css.productPickerResults}>
        {allowAll&&<button type="button" aria-pressed={!selectedId} onClick={()=>{onSelect("");onClose()}}><span><strong>全部店铺</strong><small>{allDescription}</small></span><span><strong>{stores.length} 家已绑定店铺</strong></span><span>{!selectedId?"当前选择":"选择"}</span></button>}
        {storePickerRows.map(store=><button type="button" key={store.id} aria-pressed={selectedId===store.id} onClick={()=>{onSelect(store.id);onClose()}}>
         <span><strong>{store.name}</strong><small>SHEIN · {store.region} · {store.type}</small><small>平台 ID：{store.platformStoreId||"未记录"}</small></span>
         <span><strong>{!demoStoreServiceActive(store)?"服务已到期":store.connectionIssue?"连接需处理":"已绑定"}</strong><small>{store.owner||"未分配负责人"}</small></span>
         <span>{selectedId===store.id?"当前选择":"选择"}</span>
        </button>)}
        {!storePickerRows.length?<p>没有匹配的店铺，请调整搜索或筛选条件。</p>:null}
       </div>
       <footer><span>共 {storePickerMatches.length} 家 · 第 {storePickerCurrentPage} / {storePickerPageCount} 页</span><div><button type="button" disabled={storePickerCurrentPage<=1} onClick={()=>setStorePickerPage(x=>x-1)}>上一页</button><button type="button" disabled={storePickerCurrentPage>=storePickerPageCount} onClick={()=>setStorePickerPage(x=>x+1)}>下一页</button></div></footer>
      </section>
     </div>;
}
