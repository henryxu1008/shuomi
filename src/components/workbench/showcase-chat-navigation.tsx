"use client";
import {useRouter} from "next/navigation";
import styles from "./chat-new-preview.module.css";
export function ShowcaseChatNavigation({active,onNew}:{active:"new"|"recent"|"saved";onNew:()=>void}){
 const router=useRouter();
 return <nav className={styles.chatFixedActions} aria-label="硕米Chat快捷导航">
  <button type="button" aria-current={active==="new"?"page":undefined} onClick={onNew}>＋ 新建会话</button>
  <button type="button" aria-current={active==="recent"?"page":undefined} onClick={()=>router.push("/workbench/ai/chat/recent")}>最近</button>
  <button type="button" aria-current={active==="saved"?"page":undefined} onClick={()=>router.push("/workbench/ai/chat/saved")}>收藏</button>
 </nav>;
}
