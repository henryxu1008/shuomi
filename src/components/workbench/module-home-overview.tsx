"use client";
import type {CSSProperties} from "react";
import styles from "./showcase-ecology-services.module.css";
type Entry={title:string;description:string;tag:string;action:string;path:string};
type Step=readonly [string,string,string];
type Note=readonly [string,string,string];
const accents=["#62a9ff","#4fd1bd","#ad8aff","#f4bf64","#62a9ff"];
export function ModuleHomeOverview({kind,title,description,entries,steps,notes,flowTitle,flowDescription,navigate}:{kind:"data"|"store";title:string;description:string;entries:readonly Entry[];steps:readonly Step[];notes:readonly Note[];flowTitle:string;flowDescription:string;navigate:(path:string)=>void}){
 const section=kind==="data"?"数据服务":"店铺中心";
 return <main className={styles.page} data-eco-page="home" data-module-home={kind} data-store-center-showcase={kind==="store"?"home":undefined}>
  <header className={styles.head}><small>{section} / 总览</small><h1>{title}</h1><p>{description}</p></header>
  <section className={styles.homeCards} data-module-entry-count={entries.length} aria-label="核心业务入口">
   {entries.map((entry,i)=><article key={entry.path} className={styles.homeCard} style={{"--accent":accents[i%accents.length]} as CSSProperties}><div className={styles.cardHead}><h2>{entry.title}</h2><span>{entry.tag}</span></div><p>{entry.description}</p><button type="button" onClick={()=>navigate(entry.path)}>{entry.action}</button></article>)}
  </section>
  <section className={styles.howto} aria-label={kind==="store"?"店铺业务流程":"数据使用流程"}><header><h2>{flowTitle}</h2><p>{flowDescription}</p></header><div className={styles.howtoGrid} data-module-step-count={steps.length}>{steps.map(([n,title,detail],i)=><article key={n} data-step={i}><b>{n}</b><h3>{title}</h3><p>{detail}</p></article>)}</div></section>
  <section className={styles.homeNotes}>{notes.map(([tag,title,detail])=><article key={title}><small>{tag}</small><h3>{title}</h3><p>{detail}</p></article>)}</section>
 </main>;
}
