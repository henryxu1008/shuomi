"use client";
import {useState} from "react";
import styles from "./showcase-listing-stages.module.css";

type TargetStore={id:string;name:string;platform:string;region:string;type:string};
type Props={stores:readonly TargetStore[];selected?:TargetStore;onClose:()=>void;onConfirm:(storeId:string,site:string)=>void};
export function ListingTargetDialog({stores,selected,onClose,onConfirm}:Props){
 const [draftPlatform,setDraftPlatform]=useState(selected?.platform??"");
 const [draftRegion,setDraftRegion]=useState(selected?.region??"");
 const [draftType,setDraftType]=useState(selected?.type??"");
 const [draftStore,setDraftStore]=useState(selected?.id??"");
 const platformChoices=Array.from(new Set(stores.map(s=>s.platform)));
 const regionChoices=Array.from(new Set(stores.filter(s=>s.platform===draftPlatform).map(s=>s.region)));
 const typeChoices=Array.from(new Set(stores.filter(s=>s.platform===draftPlatform&&s.region===draftRegion).map(s=>s.type)));
 const filteredTargetStores=stores.filter(s=>s.platform===draftPlatform&&s.region===draftRegion&&s.type===draftType);
 return <div className={styles.overlay} role="presentation" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className={`${styles.dialog} ${styles.targetDialog}`} role="dialog" aria-modal="true" aria-label="选择目标平台与店铺">
   <header><h2>选择目标平台与店铺</h2><p>分别选择平台、站点及店铺类型，再从连接正常、服务有效且当前账号可管理的店铺中选择。</p></header>
   <label>平台<select aria-label="选择目标平台" value={draftPlatform} onChange={e=>{setDraftPlatform(e.target.value);setDraftRegion("");setDraftType("");setDraftStore("")}}><option value="">请选择平台</option>{platformChoices.map(value=><option key={value} value={value}>{value}</option>)}</select></label>
   <label>站点<select aria-label="选择目标站点" disabled={!draftPlatform} value={draftRegion} onChange={e=>{setDraftRegion(e.target.value);setDraftType("");setDraftStore("")}}><option value="">请选择站点</option>{regionChoices.map(value=><option key={value} value={value}>{value}</option>)}</select></label>
   <label>店铺类型<select aria-label="选择目标店铺类型" disabled={!draftRegion} value={draftType} onChange={e=>{setDraftType(e.target.value);setDraftStore("")}}><option value="">请选择店铺类型</option>{typeChoices.map(value=><option key={value} value={value}>{value}</option>)}</select></label>
   <label>目标店铺<select aria-label="选择本次目标店铺" disabled={!draftType} value={draftStore} onChange={e=>setDraftStore(e.target.value)}><option value="">请选择店铺</option>{filteredTargetStores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <p>{!draftPlatform?"请先选择平台。":!draftRegion?"请选择目标站点。":!draftType?"请选择店铺类型。":filteredTargetStores.length?"仅显示符合筛选条件的可用店铺。":"当前筛选条件下暂无可用店铺。"}</p>
   <footer><button type="button" onClick={()=>onClose()}>取消</button><button type="button" className={styles.primary} disabled={!draftPlatform||!draftRegion||!draftType||!filteredTargetStores.some(s=>s.id===draftStore)} onClick={()=>{onConfirm(draftStore,draftPlatform+" · "+draftRegion)}}>确认目标店铺</button></footer>
  </section></div>;
}
