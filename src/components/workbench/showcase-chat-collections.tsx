"use client";
import {useEffect,useMemo,useState} from "react";
import styles from "./showcase-chat-collections.module.css";
import {useRouter} from "next/navigation";
import {ShowcaseChatNavigation} from "./showcase-chat-navigation";
import {readChatHistory,writeChatHistory,openChatHistory,clearActiveChat,activeChatKey,type Conversation} from "./showcase-chat-history";

type Dialog={kind:"rename"|"delete"|"detail";id:string}|null;
export function ShowcaseChatCollections({mode,organizationId="SM-ENT-000001",memberId="admin"}:{mode:"recent"|"saved";organizationId?:string;memberId?:string}){
 const router=useRouter();
 const [items,setItems]=useState<Conversation[]>(()=>readChatHistory(organizationId,memberId));
 const [query,setQuery]=useState("");
 const [menu,setMenu]=useState<string|null>(null);
 const [dialog,setDialog]=useState<Dialog>(null);
 const [draft,setDraft]=useState("");
 const [notice,setNotice]=useState("");
 useEffect(()=>{setItems(readChatHistory(organizationId,memberId));setQuery("");setMenu(null);setDialog(null);setNotice("")},[organizationId,memberId,mode]);
 useEffect(()=>{if(!menu&&!dialog)return;const close=(event:KeyboardEvent)=>{if(event.key==="Escape"){setMenu(null);setDialog(null)}};document.addEventListener("keydown",close);return()=>document.removeEventListener("keydown",close)},[menu,dialog]);
 const rows=useMemo(()=>items.filter(x=>!x.deleted&&(mode!=="saved"||x.favorite)).filter(x=>(x.title+" "+x.description).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),[items,mode,query]);
 const selected=dialog?items.find(item=>item.id===dialog.id):undefined;
 function update(id:string,change:Partial<Conversation>,feedback:string){const next=readChatHistory(organizationId,memberId).map(item=>item.id===id?{...item,...change}:item);try{writeChatHistory(organizationId,memberId,next);if(change.deleted){const active=JSON.parse(localStorage.getItem(activeChatKey(organizationId,memberId))||"null");if(active?.id===id)clearActiveChat(organizationId,memberId)}}catch{}setItems(next);setMenu(null);setDialog(null);setNotice(feedback)}
 function openRename(item:Conversation){setMenu(null);setDraft(item.title);setDialog({kind:"rename",id:item.id})}
 function saveRename(){if(!selected)return;const title=draft.trim();if(!title||new TextEncoder().encode(title).length>256)return;update(selected.id,{title},"会话名称已更新（仅演示）。")}
 function favorite(item:Conversation){update(item.id,{favorite:!item.favorite},item.favorite?"已取消收藏。原始会话仍保留在最近会话中。":"已加入收藏会话（仅演示）。")}
 return <section className={styles.root} data-chat-collection-preview={mode}>
   <div style={{display:"flex",justifyContent:"flex-end"}}><ShowcaseChatNavigation active={mode} onNew={()=>{clearActiveChat(organizationId,memberId);router.push("/workbench/ai/chat/new")}}/></div>
   <div className={styles.filters}><label>搜索会话标题或内容<input value={query} onChange={e=>setQuery(e.target.value)} placeholder={mode==="saved"?"搜索收藏会话标题或内容":"搜索最近会话标题或内容"}/></label><button type="button" onClick={()=>setQuery("")}>重置</button><button type="button" className={styles.primary} onClick={()=>{setMenu(null);setNotice("已按当前关键词筛选演示会话。")}}>确定</button></div>
   {notice?<div className={styles.notice} role="status">{notice}<button type="button" aria-label="关闭提示" onClick={()=>setNotice("")}>×</button></div>:null}
   <div className={styles.list} aria-label={mode==="saved"?"收藏会话列表":"最近会话列表"}>
     {rows.length?rows.map(item=><article className={styles.row} data-menu-open={menu===item.id?"true":undefined} key={item.id}>
       <button type="button" className={styles.mainAction} onClick={()=>{setMenu(null);setDialog({kind:"detail",id:item.id})}} aria-label={`查看会话：${item.title}`}>
         <span className={styles.clock} aria-hidden="true">{item.favorite?"★":"◷"}</span>
         <span className={styles.titleArea}><strong>{item.title}</strong><small>{item.description}</small></span>
         <time>{item.time}</time>
       </button>
       <div className={styles.menuHost}><button type="button" className={styles.dots} aria-label={`更多操作：${item.title}`} aria-expanded={menu===item.id} aria-haspopup="menu" onClick={()=>setMenu(current=>current===item.id?null:item.id)}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" style={{display:"block",flexShrink:0}}><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>
         {menu===item.id?<div role="menu" className={styles.menu} aria-label={`会话操作：${item.title}`}>
           <button type="button" role="menuitem" onClick={()=>openRename(item)}>重命名</button>
           <button type="button" role="menuitem" onClick={()=>favorite(item)}>{item.favorite?"取消收藏":"加入收藏会话"}</button>
           <button type="button" role="menuitem" className={styles.danger} onClick={()=>{setMenu(null);setDialog({kind:"delete",id:item.id})}}>删除会话</button>
         </div>:null}
       </div>
     </article>):<div className={styles.empty}><strong>{mode==="saved"?"没有找到符合条件的收藏会话":"没有找到符合条件的最近会话"}</strong><p>试试其他关键词，或清空筛选条件。</p><button type="button" onClick={()=>setQuery("")}>清空筛选</button></div>}
   </div>
   <p className={styles.footnote}>{mode==="saved"?"取消收藏仅移出本列表，原始会话仍保留在最近会话中。":"选择会话可查看演示详情，右侧三点菜单可重命名、收藏或删除演示记录。"} 本页操作仅作用于当前浏览器的展示数据。</p>
   {menu?<button type="button" className={styles.dismiss} aria-label="关闭菜单" onClick={()=>setMenu(null)}/>:null}
   {dialog&&selected?<div className={styles.backdrop} onMouseDown={event=>{if(event.target===event.currentTarget)setDialog(null)}}>
     {dialog.kind==="rename"?<form className={styles.modal} role="dialog" aria-modal="true" aria-label="重命名会话" onSubmit={event=>{event.preventDefault();saveRename()}}>
       <div className={styles.modalHeader}><h2>重命名会话</h2><button type="button" aria-label="关闭重命名" onClick={()=>setDialog(null)}>×</button></div>
       <label>会话名称<input autoFocus value={draft} onChange={event=>setDraft(event.target.value)} maxLength={256}/></label>
       {new TextEncoder().encode(draft.trim()).length>256?<p>会话名称不得超过256字节。</p>:null}
       <footer><button type="button" onClick={()=>setDialog(null)}>取消</button><button type="submit" className={styles.primary} disabled={!draft.trim()||new TextEncoder().encode(draft.trim()).length>256}>保存</button></footer>
     </form>:dialog.kind==="delete"?<section className={styles.modal} role="alertdialog" aria-modal="true" aria-label="确认删除会话">
       <div className={styles.modalHeader}><h2>删除会话</h2><button type="button" aria-label="关闭删除确认" onClick={()=>setDialog(null)}>×</button></div>
       <p>确定删除「{selected.title}」吗？此操作会删除演示会话，而不只是取消收藏。</p><p>删除后将从本浏览器演示的最近会话与收藏会话中移除，不会影响任何真实业务数据。</p>
       <footer><button type="button" onClick={()=>setDialog(null)}>取消</button><button type="button" className={styles.dangerButton} onClick={()=>update(selected.id,{deleted:true},"已删除演示会话。")}>确认删除</button></footer>
     </section>:<section className={`${styles.modal} ${styles.historyModal}`} role="dialog" aria-modal="true" aria-label="查看会话演示">
       <div className={styles.modalHeader}><h2>{selected.title}</h2><button type="button" aria-label="关闭会话详情" onClick={()=>setDialog(null)}>×</button></div>
       <div className={styles.historyBody}>
         <div className={styles.historyThread} aria-label="历史对话内容">{selected.snapshot?.messages.length?selected.snapshot.messages.map((m,i)=>{const item=m as {role?:string;text?:string;approval?:string;jobStatus?:string;createdProjectId?:string};return <article key={i} className={styles.historyTurn} data-role={item.role==="user"?"user":"assistant"}><strong>{item.role==="user"?"我":"硕米 AI"}</strong><p>{item.text}</p>{item.approval&&<small>{item.approval==="knowledge"?"知识条目":item.approval==="skill"?"技能草案":"报告草案"} · {item.jobStatus==="ready"?"待审核":item.jobStatus==="failed"?"生成失败":"待处理"} · 继续会话后操作</small>}{item.createdProjectId&&<small>关联项目 · 继续会话后查看</small>}</article>}):<p>此历史记录暂无完整对话内容。</p>}</div>
         <aside className={styles.historyContext} aria-label="历史会话信息"><h3>会话信息</h3><dl><dt>最近更新</dt><dd>{selected.time}</dd><dt>工作方式</dt><dd>{["创建会话","执行定时任务","加入我的项目","加入我的知识库","保存为我的技能","加入我的报告","发起任务"][selected.snapshot?.modeIndex??0]||"创建会话"}</dd><dt>收藏状态</dt><dd>{selected.favorite?"已收藏":"未收藏"}</dd></dl><h3>关联店铺</h3>{selected.snapshot?.stores?.length?<ul>{selected.snapshot.stores.map(name=><li key={name}>{name}</li>)}</ul>:<p>未关联店铺</p>}<h3>关联资源</h3>{selected.snapshot?.resources?.length?<ul>{selected.snapshot.resources.map(name=><li key={name}>{name}</li>)}</ul>:<p>未关联资源</p>}{selected.snapshot?.draft&&<><h3>未提交的输入</h3><p>{selected.snapshot.draft}</p></>}<p className={styles.historyHint}>继续会话将恢复历史消息及原有操作入口。</p></aside>
       </div>
       <footer><button type="button" onClick={()=>setDialog(null)}>返回列表</button>{selected.snapshot?<button type="button" className={styles.primary} onClick={()=>{try{if(openChatHistory(organizationId,memberId,selected))router.push("/workbench/ai/chat/new")}catch{setNotice("恢复会话失败，请检查浏览器存储权限。");setDialog(null)}}}>继续会话</button>:null}</footer>
     </section>}
   </div>:null}
 </section>;
}
