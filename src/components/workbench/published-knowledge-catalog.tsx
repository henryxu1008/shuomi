"use client";
import {useEffect,useRef,useState} from "react";
import styles from "./route-detail-preview.module.css";
import {enableKnowledge,readKnowledgeState,writeKnowledgeState} from "./showcase-knowledge-groups";

type PublishedDemoKnowledge={id:string;name:string;description:string;category:string;version:number;legacy?:boolean};
const demoCatalogKey="shuomi-admin-public-catalog-v1";
const legacyDemoKnowledge:PublishedDemoKnowledge={id:"knowledge-01",name:"电商运营方法",description:"围绕选品、商品和店铺日常运营，整理常用方法与实践资料。",category:"运营方法",version:1,legacy:true};
function readPublishedDemoKnowledge():PublishedDemoKnowledge[]{
  try{
    const data=JSON.parse(localStorage.getItem(demoCatalogKey)||"null");
    if(data?.schema!==1||!Array.isArray(data.entries))return [legacyDemoKnowledge];
    const entries=(data.entries as unknown[]).filter((x:unknown):x is {id:string;section:string;active:boolean;current?:{id:string;section:string;name:string;description:string;fields?:string[];version:number}}=>Boolean(x&&typeof x==="object"&&"id" in x&&typeof x.id==="string"&&"section" in x&&x.section==="knowledge"&&"active" in x&&typeof x.active==="boolean"));
    const result=entries.some(x=>x.id==="knowledge-01")?[]:[legacyDemoKnowledge];
    for(const entry of entries.slice(0,200)){
      const v=entry.current;
      if(!entry.active||!v||v.id!==entry.id||v.section!=="knowledge"||typeof v.name!=="string"||!v.name.trim()||typeof v.description!=="string"||!Number.isSafeInteger(v.version)||v.version<1)continue;
      result.push({id:entry.id,name:v.name.slice(0,100),description:v.description.slice(0,1000),category:typeof v.fields?.[0]==="string"&&v.fields[0].trim()?v.fields[0].slice(0,40):"运营方法",version:v.version});
    }
    return result;
  }catch{return [legacyDemoKnowledge]}
}
export function PublishedKnowledgeCatalog({organizationId,memberId,active,setActive,query,setQuery,submit,setMessage}:{organizationId:string;memberId:string;active:string;setActive:(v:string)=>void;query:string;setQuery:(v:string)=>void;submit:(v:string)=>void;setMessage:(v:string)=>void}){
  const [items,setItems]=useState<PublishedDemoKnowledge[]>([legacyDemoKnowledge]);
  const [reading,setReading]=useState<PublishedDemoKnowledge|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const refresh=()=>setItems(readPublishedDemoKnowledge());
    const storage=(event:StorageEvent)=>{if(event.key===demoCatalogKey||event.key===null)refresh()};
    refresh();window.addEventListener("storage",storage);window.addEventListener("focus",refresh);
    return()=>{window.removeEventListener("storage",storage);window.removeEventListener("focus",refresh)};
  },[]);
  useEffect(()=>{if(reading&&!dialog.current?.open)dialog.current?.showModal()},[reading]);
  const categories=["全部",...new Set(items.map(x=>x.category))];
  const filtered=items.filter(x=>(x.name+" "+x.description).includes(query)&&(active==="全部"||!categories.includes(active)||active===x.category));
  function enable(item:PublishedDemoKnowledge){
    try{
      if(item.legacy){const added=enableKnowledge(organizationId,memberId,item.name,item.description);setMessage(added?"已加入我的知识库，可前往我的知识库设置分组。":"该知识库已经启用，请前往我的知识库查看。");return}
      const available=readPublishedDemoKnowledge().find(x=>x.id===item.id&&x.version===item.version&&!x.legacy);
      if(!available){setMessage("该版本已下架或更新，请刷新官方知识列表后选择当前版本。");setItems(readPublishedDemoKnowledge());return}
      const id="official-admin:"+available.id+":v"+available.version;
      const current=readKnowledgeState(organizationId,memberId);
      if(current.items.some(x=>x.id===id)){setMessage("该版本已经启用，请前往我的知识库查看。");return}
      writeKnowledgeState(organizationId,memberId,{...current,items:[...current.items,{id,name:available.name+" · V"+available.version,description:available.description,origin:"官方",group:"",version:available.version,updated:Date.now()}]});
      setMessage("已加入我的知识库 V"+available.version+"，原有版本及引用保持不变。");
    }catch{setMessage("保存失败，请检查浏览器存储权限。")}
  }
  return <><section className={styles.category}><div><h2>官方知识列表</h2><p>按分类查找知识，查看介绍后按需启用</p></div>{categories.map(x=><button onClick={()=>setActive(x)} className={(active===x||x==="全部"&&!categories.includes(active))?styles.selected:""} key={x}>{x}</button>)}<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="输入知识名称或关键词"/></section><section className={styles.cards}>{filtered.map(item=><article className={styles.card} key={item.id}><span className={styles.knowledgeTag}>{item.category}{item.legacy?"":" · V"+item.version}</span><h3>{item.name}</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{item.description}</p><div className={styles.cardActions}><button className={styles.primary} onClick={()=>enable(item)}>启用</button><button onClick={()=>item.legacy?submit("知识介绍"):setReading(item)}>介绍</button></div></article>)}{!filtered.length&&<p>暂无符合条件的已发布官方知识。</p>}</section><dialog ref={dialog} aria-label="官方知识介绍" onClose={()=>setReading(null)} style={{width:"min(680px,94vw)",maxHeight:"85vh",overflow:"auto",color:"inherit",background:"var(--surface, #fff)",border:"1px solid currentColor",borderRadius:12,padding:24}}>{reading&&<><header><h2>{reading.name} · V{reading.version}</h2><p>硕米管理端发布 · 本地演示</p></header><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{reading.description}</p><div className={styles.cardActions}><button onClick={()=>dialog.current?.close()}>关闭</button><button className={styles.primary} onClick={()=>{enable(reading);dialog.current?.close()}}>启用</button></div></>}</dialog></>;
}

