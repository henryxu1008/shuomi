"use client";
import {useState} from "react";
import {visibleHistory,versionNumber,type KnowledgeRevision,type VersionedKnowledge} from "./knowledge-version-history";
type Props={item:VersionedKnowledge;resourceName:string;typeName:"技能"|"报告";usage:{projects:number;tasks?:number};onClose:()=>void;onAction:(version:number,action:"delete")=>void;onReference?:(version:number)=>void};
export function ResourceVersionDialog({item,resourceName,typeName,usage,onClose,onAction,onReference}:Props){
 const [page,setPage]=useState(1);
 const [view,setView]=useState<KnowledgeRevision|null>(null);
 const [confirm,setConfirm]=useState<{revision:KnowledgeRevision;action:"delete"}|null>(null);
 const history=visibleHistory(item,true);
 const pages=Math.max(1,Math.ceil(history.length/10));
 const current=Math.min(page,pages);
 const shown=history.slice((current-1)*10,current*10);
 const overlay={position:"fixed" as const,inset:0,zIndex:2100,background:"rgba(4,13,29,.78)",display:"grid",placeItems:"center",padding:18};
 const panel={width:"min(860px,96vw)",maxHeight:"86vh",overflow:"auto" as const,background:"var(--panel,var(--card,#142237))",color:"var(--text,inherit)",border:"1px solid var(--line,#415064)",borderRadius:12,padding:22,display:"grid",gap:13};
 const button={border:"1px solid var(--line,#536278)",borderRadius:7,padding:"7px 12px",fontSize:13,cursor:"pointer",background:"transparent",color:"inherit"};
 return <div style={overlay} onMouseDown={event=>{if(event.target===event.currentTarget&&!confirm&&!view)onClose()}}><section role="dialog" aria-modal="true" aria-label={typeName+"版本记录"} style={panel}>
 <header style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center"}}><div><small>{typeName} / 版本记录</small><h2 style={{margin:"6px 0",fontSize:20}}>{resourceName}</h2></div><button style={button} type="button" onClick={onClose}>关闭</button></header>
 <div style={{display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:10,borderBottom:"1px solid var(--line,#536278)",paddingBottom:12}}><span>当前 V{versionNumber(item)} · 历史 {item.versions?.length??0} 条</span></div>
 <p style={{fontSize:13,opacity:.75,margin:0}}>每页 10 条。历史版本可查看、引用或删除；删除后保留最少审计记录。正在使用的版本应先核对引用。</p>
 {shown.map(v=><div key={v.version} style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:12,padding:"12px 0",borderBottom:"1px solid var(--line,#536278)"}}><div style={{display:"grid",gap:5}}><strong>V{v.version} · {v.name}</strong><small style={{opacity:.72}}>{new Date(v.createdAt).toLocaleDateString("zh-CN")} · {v.deletedAt?"正文已删除":v.usedBy?"创建时已有引用":"历史版本"}</small></div><div style={{display:"flex",gap:7}}>{!v.deletedAt&&<button type="button" style={button} onClick={()=>setView(v)}>查看</button>}{!v.deletedAt&&onReference&&<button type="button" style={button} onClick={()=>onReference(v.version)}>引用</button>}{!v.deletedAt&&<button type="button" style={{...button,color:"#e16c6c"}} onClick={()=>setConfirm({revision:v,action:"delete"})}>删除</button>}</div></div>)}
 {!shown.length&&<p style={{opacity:.75,fontSize:13}}>暂无历史版本。正文或执行定义发生实质修订后才会生成新版本。</p>}
 {pages>1&&<div style={{display:"flex",justifyContent:"flex-end",gap:10,alignItems:"center"}}><span>第 {current}/{pages} 页</span><button type="button" style={button} disabled={current===1} onClick={()=>setPage(v=>v-1)}>上一页</button><button type="button" style={button} disabled={current===pages} onClick={()=>setPage(v=>v+1)}>下一页</button></div>}
 {view&&<div style={overlay}><section role="dialog" aria-modal="true" aria-label="历史版本正文" style={panel}><header style={{display:"flex",justifyContent:"space-between"}}><strong>V{view.version} · {view.name}</strong><button type="button" style={button} onClick={()=>setView(null)}>关闭</button></header><div style={{lineHeight:1.8,maxHeight:"60vh",overflow:"auto"}}>{view.definition?.fields?.length?view.definition.fields.map(field=><section key={field.key} style={{padding:"12px 0",borderBottom:"1px solid var(--line,#536278)"}}><h3 style={{fontSize:16,margin:"0 0 8px"}}>{field.label}</h3><div style={{whiteSpace:"pre-wrap"}}>{field.value}</div></section>):<div style={{whiteSpace:"pre-wrap"}}>{view.description||"历史正文已删除"}</div>}</div><footer style={{display:"flex",gap:8,justifyContent:"flex-end"}}>{onReference&&<button type="button" style={button} onClick={()=>onReference(view.version)}>引用到硕米 Chat</button>}</footer></section></div>}
 {confirm&&<div style={overlay}><section role="alertdialog" aria-modal="true" aria-label="版本操作确认" style={{...panel,width:"min(510px,95vw)"}}><h3 style={{margin:0}}>删除 V{confirm.revision.version}？</h3><p style={{lineHeight:1.65}}>删除后无法查看此版本完整正文，版本号、删除时间等最少记录保留；已执行任务不会自动重新执行。</p><p style={{fontSize:13,opacity:.85}}>当前资源关联 {usage.projects} 个项目、{usage.tasks===undefined?"待核验":usage.tasks+" 个"}任务（历史引用可能更多）。</p><div style={{display:"flex",justifyContent:"flex-end",gap:9}}><button type="button" style={button} onClick={()=>setConfirm(null)}>取消</button><button type="button" style={{...button,color:"#e16c6c"}} onClick={()=>{onAction(confirm.revision.version,confirm.action);setConfirm(null)}}>确认删除正文</button></div></section></div>}
 </section></div>
}
