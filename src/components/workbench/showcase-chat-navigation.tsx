"use client";
import {useRouter} from "next/navigation";
import styles from "./chat-new-preview.module.css";
export function ShowcaseChatNavigation({active,onNew,expanded=false,onToggleExpanded}:{active:"new"|"recent"|"saved";onNew:()=>void;expanded?:boolean;onToggleExpanded?:()=>void}){
 const router=useRouter();
 return <nav className={styles.chatFixedActions} aria-label="硕米Chat快捷导航">
  {onToggleExpanded&&<button type="button" className={styles.chatExpandAction} aria-label={expanded?"还原会话":"最大化会话"} title={expanded?"还原会话":"最大化会话"} aria-pressed={expanded} onClick={onToggleExpanded}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{expanded?<path d="M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6"/>:<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>}</svg><span>{expanded?"还原":"最大化"}</span></button>}
  <button type="button" aria-current={active==="new"?"page":undefined} onClick={onNew}>＋ 新建会话</button>
  <button type="button" aria-current={active==="recent"?"page":undefined} onClick={()=>router.push("/workbench/ai/chat/recent")}>最近</button>
  <button type="button" aria-current={active==="saved"?"page":undefined} onClick={()=>router.push("/workbench/ai/chat/saved")}>收藏</button>
 </nav>;
}
