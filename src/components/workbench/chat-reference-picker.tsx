"use client";
import {useState} from "react";
import {chatResourceTabs,chatResourceToken,normalizeChatResources,type ChatResource} from "./chat-resource-catalog";
import styles from "./chat-new-preview.module.css";
export type PickerStore={id:string;name:string;platform:string;region:string;type:string};
type Props={mode:"resources"|"stores";resources:ChatResource[];stores:PickerStore[];initial:string[];initialTab?:string;lockedTab?:string;single?:boolean;nested?:boolean;datasetNotice?:string;onTabChange?:(tab:string)=>void;onClose:()=>void;onConfirm:(ids:string[])=>void};
/** Shared existing Chat resource/store drawer. */
export function ChatReferencePicker({mode:drawer,resources:resourceCatalog,stores,initial,initialTab="我的数据",lockedTab,single=false,nested=false,datasetNotice,onTabChange,onClose,onConfirm}:Props){
 const [resourceTab,setResourceTab]=useState(lockedTab??initialTab),[resourceSearch,setResourceSearch]=useState(""),[dataCategory,setDataCategory]=useState("全部");
 const [storeSearch,setStoreSearch]=useState(""),[storePlatform,setStorePlatform]=useState(""),[storeSite,setStoreSite]=useState(""),[storeType,setStoreType]=useState("");
 const [pendingResources,setPendingResources]=useState(drawer==="resources"?initial:[]),[pendingStores,setPendingStores]=useState(drawer==="stores"?initial:[]);
 const selectedPending=normalizeChatResources(resourceCatalog,pendingResources).filter(id=>resourceCatalog.some(r=>r.available&&chatResourceToken(r)===id));
 const visibleResources=resourceCatalog.filter(item=>item.tab===resourceTab&&(resourceTab!=="我的数据"||dataCategory==="全部"||item.category===dataCategory)&&[item.name,item.description,item.category,item.version,item.id].join(" ").toLowerCase().includes(resourceSearch.toLowerCase()));
 const visibleStores=stores.filter(row=>[row.name,row.platform,row.region,row.type].join(" ").toLowerCase().includes(storeSearch.toLowerCase())&&(!storePlatform||row.platform===storePlatform)&&(!storeSite||row.region===storeSite)&&(!storeType||row.type===storeType));
 const toggle=(values:string[],value:string,setter:(v:string[])=>void)=>setter(values.includes(value)?values.filter(x=>x!==value):single?[value]:[...values,value]);
 const options=(key:"platform"|"region"|"type")=>[...new Set(stores.map(s=>s[key]))];
 return <div className={styles.workspace} style={{display:"contents"}}><div className={styles.overlay} data-shared-chat-reference-picker={drawer} style={nested?{zIndex:10100}:undefined} role="presentation" onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();onClose()}}} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="chat-drawer-title">
        <header><div><h2 id="chat-drawer-title">{drawer === "resources" ? "选择资源与能力" : "关联店铺"}</h2><p>{drawer === "resources" ? "按现有菜单查找资源；商品、批次、版本和数据集都在「我的数据」内，系统按任务需要推荐。" : "选择业务范围，硕米将只使用所选店铺的数据。"}</p></div><button aria-label="关闭" onClick={() => onClose()}>×</button></header>
        {drawer === "resources" ? <>
          <nav className={styles.resourceTabs} aria-label="资源与能力分类">{chatResourceTabs.map(tab => <button key={tab} disabled={Boolean(lockedTab&&lockedTab!==tab)} className={resourceTab === tab ? styles.tabSelected : ""} onClick={() => { setResourceTab(tab); onTabChange?.(tab); setResourceSearch("");setDataCategory("全部"); }}>{tab}</button>)}</nav>
          <div className={styles.drawerSearch}><input autoFocus value={resourceSearch} onChange={event => setResourceSearch(event.target.value)} placeholder="搜索资源名称或关键词"/><span>{visibleResources.length} 项</span></div>
          {resourceTab==="我的数据"&&<nav className={styles.resourceTabs} aria-label="我的数据内部分类">{["全部","采集批次","自有商品库","数据集"].map(category=><button type="button" key={category} className={dataCategory===category?styles.tabSelected:""} onClick={()=>setDataCategory(category)}>{category}</button>)}</nav>}
          {resourceTab==="我的数据"&&<p className={styles.resourceCategoryHint}>采集批次、自有商品库及数据集统一从「我的数据」选择，批次与优化版本在这里直接引用。</p>}
          {resourceTab==="我的数据"&&datasetNotice&&<p role="status">{datasetNotice}</p>}
          <div className={styles.resourceList}>{visibleResources.map((item, index) => {const token=chatResourceToken(item);return <label key={token}><input type="checkbox" aria-label={item.name} disabled={!item.available} checked={selectedPending.includes(token)} onChange={()=>toggle(selectedPending,token,setPendingResources)}/><span><strong>{item.name}</strong><small>{item.category||item.tab} · {item.version|| (item.capability==="invoke"?"待授权调用":"可引用")} · {item.description.slice(0,100)}</small></span><b data-tone={index}>{item.available?"可引用":"已归档"}</b></label>})}{!visibleResources.length&&<p>当前分类暂无匹配资源，请在原业务模块添加或启用。</p>}</div>
          <footer className={styles.drawerFooter}><span>已选择 {selectedPending.length} 项</span><button onClick={() => setPendingResources([])}>清空</button><button className={styles.primary} disabled={nested&&!selectedPending.length} onClick={()=>onConfirm(selectedPending)}>确认引用</button></footer>
        </> : <>
          <div className={styles.storeFilters}><select aria-label="平台" value={storePlatform} onChange={event => setStorePlatform(event.target.value)}><option value="">全部平台</option>{options("platform").map(x=><option key={x}>{x}</option>)}</select><select aria-label="站点" value={storeSite} onChange={event => setStoreSite(event.target.value)}><option value="">全部站点</option>{options("region").map(x=><option key={x}>{x}</option>)}</select><select aria-label="店铺类型" value={storeType} onChange={event => setStoreType(event.target.value)}><option value="">全部类型</option>{options("type").map(x=><option key={x}>{x}</option>)}</select></div>
          <div className={styles.drawerSearch}><input autoFocus value={storeSearch} onChange={event => setStoreSearch(event.target.value)} placeholder="搜索店铺名称"/><span>{visibleStores.length} 家</span></div>
          <div className={styles.storeList}>{visibleStores.map(row => <label key={row.id}><input type="checkbox" aria-label={row.name} checked={pendingStores.includes(row.id)} onChange={() => toggle(pendingStores, row.id, setPendingStores)}/><span><strong>{row.name}</strong><small>{row.platform} · {row.region} · {row.type}</small></span><i>正常</i></label>)}{!visibleStores.length&&<p>当前暂无符合条件的可用店铺。</p>}</div>
          <footer className={styles.drawerFooter}><span>已选择 {pendingStores.length} 家店铺</span><button onClick={() => { setPendingStores([]); setStorePlatform(""); setStoreSite(""); setStoreType(""); setStoreSearch(""); }}>重置</button><button className={styles.primary} disabled={nested&&!pendingStores.length} onClick={()=>onConfirm(pendingStores.filter(id=>stores.some(s=>s.id===id)))}>确认关联</button></footer>
        </>}
      </section>
    </div></div>;
}
