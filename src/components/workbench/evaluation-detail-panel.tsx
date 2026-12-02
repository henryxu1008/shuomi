"use client";
import type {ReactNode} from "react";
import {evaluationVersion,type EvaluationJournalOwner} from "./evaluation-journal";
import type {EvaluationIssue} from "./task-evaluation-gate";
import s from "./evaluation-detail-panel.module.css";

const labels:Record<EvaluationIssue["kind"],string>={source:"业务记录",resource:"资源与版本",store:"店铺授权",executor:"执行能力"};
export function EvaluationDetailPanel({name,goal,owner,issues,renderActions,children}:{name:string;goal:string;owner:EvaluationJournalOwner;issues:EvaluationIssue[];renderActions:(issue:EvaluationIssue)=>ReactNode;children?:ReactNode}){
 const version=evaluationVersion(owner);
 const history=[...(owner.evaluationHistory??[])].reverse();
 return <div className={s.body} data-evaluation-detail="true">
  <div className={s.heading}><div><h3>{name}</h3><p>{goal}</p></div><div className={s.meta}><strong className={s.status}>评估中{version?" · V"+version:""}</strong><small>{owner.evaluationCheckedAt?"上次评估："+new Date(owner.evaluationCheckedAt).toLocaleString("zh-CN"):"尚未保存评估结果"}</small></div></div>
  <div className={s.columns}>
   <aside className={s.sidebar}><h3>评估情况</h3><div className={s.checks}>{(Object.keys(labels) as EvaluationIssue["kind"][]).map(kind=>{const count=issues.filter(issue=>issue.kind===kind).length;return <div key={kind}><span>{labels[kind]}</span><b data-result={count?"blocked":"clear"}>{count?count+" 项待处理":"未发现阻断"}</b></div>})}</div>
    <h3>评估历史</h3>{history.length?<div className={s.history}>{history.map(entry=><article key={entry.version}><div><strong>V{entry.version}</strong><span data-result={entry.outcome==="passed"?"clear":"blocked"}>{entry.outcome==="passed"?"通过":"待处理"}</span></div><small>{new Date(entry.checkedAt).toLocaleString("zh-CN")}</small>{entry.issues.map(issue=><p key={issue.key}>{issue.title}</p>)}</article>)}</div>:<p className={s.muted}>首次评估结果尚未保存。</p>}
   </aside>
   <section className={s.results}><div className={s.sectionHead}><h3>评估结果与处理建议</h3><span>{issues.length} 项待处理</span></div>
   {issues.length?issues.map(issue=><article key={issue.key} className={s.issue}><small>{labels[issue.kind]}</small><strong>{issue.title}</strong><p>{issue.detail}</p><div className={s.actions}>{renderActions(issue)}</div></article>):<div className={s.empty}>当前检查未发现阻断问题，请重新评估并保存检查结果。</div>}
   {children&&<div className={s.actions}>{children}</div>}
   <p className={s.note}>原记录、历史结果及已完成步骤保持不变。评估通过后仍需确认执行方案。</p>
   </section>
  </div>
 </div>
}
