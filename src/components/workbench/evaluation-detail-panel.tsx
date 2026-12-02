"use client";
import type {ReactNode} from "react";
import {evaluationVersion,type EvaluationJournalOwner} from "./evaluation-journal";
import type {EvaluationIssue} from "./task-evaluation-gate";
import {inspectExecutionRequest,type ExecutionResource,type ExecutionStore} from "./task-execution-preflight";
import s from "./evaluation-detail-panel.module.css";

const labels:Record<EvaluationIssue["kind"],string>={source:"业务记录与方案",resource:"资源与版本",store:"店铺绑定与服务",executor:"正式执行能力"};
const kinds:Record<string,string>={store:"店铺",knowledge:"知识库",skill:"技能",report:"报告",agent:"智能体",tool:"工具",batch:"商品批次",product:"商品",data:"数据",module:"业务模块"};
type Reference={id:string;kind:string;label?:string;version?:string};
type PlanItem={title:string;detail?:string;status?:string};
export function EvaluationDetailPanel({name,goal,scope,owner,issues,renderActions,plan,planLabel,references,resources,stores}:{name:string;goal:string;scope?:string;owner:EvaluationJournalOwner;issues:EvaluationIssue[];renderActions:(issue:EvaluationIssue)=>ReactNode;plan:PlanItem[];planLabel:"项目任务分解"|"任务执行步骤";references:Reference[];resources:readonly ExecutionResource[];stores:readonly ExecutionStore[]}){
 const version=evaluationVersion(owner);
 const history=[...(owner.evaluationHistory??[])].reverse();
 const systemIssues=issues.filter(issue=>issue.kind==="executor"),userIssues=issues.filter(issue=>issue.kind!=="executor");
 const refs=[...new Map(references.map(ref=>[ref.kind+":"+ref.id,ref])).values()];
 const storeRefs=refs.filter(ref=>ref.kind==="store");
 const resourceRefs=refs.filter(ref=>ref.kind!=="store");
 const checks=inspectExecutionRequest({storeIds:storeRefs.map(ref=>ref.id),resourceRefs:resourceRefs.map(ref=>({id:ref.id,kind:ref.kind}))},resources,stores).findings;
 const refRows=refs.map(ref=>{
  const store=ref.kind==="store"?stores.find(r=>r.id===ref.id):undefined;
  const resource=ref.kind!=="store"?resources.find(r=>r.id===ref.id&&(!ref.kind||r.kind===ref.kind)):undefined;
  const pinned=ref.version?resources.find(r=>r.available&&r.kind===ref.kind&&((r.id===ref.id&&r.version===ref.version)||r.id===ref.id.replace(/@V\d+$/i,"")+"@"+ref.version)):undefined;
  const found=checks.find(r=>r.kind===(ref.kind==="store"?"store":"resource")&&r.id===ref.id);
  const ready=ref.version?Boolean(pinned):found?.status==="ready";
  return {...ref,kindLabel:kinds[ref.kind]??"资源",label:ref.label||store?.name||resource?.name||"原引用记录",version:ref.version||resource?.version,ready};
 });
 const has=(kind:EvaluationIssue["kind"])=>issues.some(issue=>issue.kind===kind);
 const planOk=plan.length>0&&plan.every(item=>item.title.trim())&&!issues.some(issue=>issue.key==="plan:required");
 const resourceBlocked=has("resource")||refRows.some(ref=>ref.kind!=="store"&&!ref.ready);
 const storeBlocked=has("store")||refRows.some(ref=>ref.kind==="store"&&!ref.ready);
 const reviewBlocked=userIssues.length>0||!planOk||resourceBlocked||storeBlocked||!goal.trim();
 const progress=[
  {label:"业务目标分析",status:goal.trim()?"目标已记录":"待补充",blocked:!goal.trim()},
  {label:planLabel==="项目任务分解"?"项目任务规划":"任务步骤规划",status:planOk?"已形成方案":"待完善",blocked:!planOk},
  {label:"资源匹配",status:resourceBlocked?"待核对":resourceRefs.length?"已找到引用":"未关联额外资源",blocked:resourceBlocked},
  {label:"资源补齐",status:resourceBlocked?"待处理":"未发现资源缺口",blocked:resourceBlocked},
  {label:"执行条件检查",status:reviewBlocked?"存在待核对事项":systemIssues.length?"正式服务受限":"当前检查无阻断",blocked:reviewBlocked||systemIssues.length>0}
 ];
 return <div className={s.body} data-evaluation-detail="true">
  <div className={s.heading}><div><h3>{planLabel==="项目任务分解"?"项目目标":"任务目标"}</h3>{planLabel==="任务执行步骤"&&<strong className={s.taskName}>{name}</strong>}<p>{goal||"尚未填写业务目标"}</p>{scope&&<small className={s.muted}>业务范围：{scope}</small>}</div><div className={s.meta}><strong className={s.status}>评估中{version?" · V"+version:""}</strong><small>{owner.evaluationCheckedAt?"上次评估："+new Date(owner.evaluationCheckedAt).toLocaleString("zh-CN"):"尚未保存评估结果"}</small></div></div>
  <div className={s.columns}>
   <aside className={s.sidebar}><h3>评估进度</h3><div className={s.checks}>{progress.map(item=><div key={item.label}><span>{item.label}</span><b data-result={item.blocked?"blocked":"clear"}>{item.status}</b></div>)}</div>
    <h3>关联业务与资源</h3>{refRows.length?<div className={s.references}>{refRows.map(ref=><article key={ref.kind+":"+ref.id}><small>{ref.kindLabel}{ref.version?" · "+ref.version:""}</small><strong>{ref.label}</strong><span data-result={ref.ready?"clear":"blocked"}>{ref.ready?(ref.kind==="store"?"演示绑定有效":"已匹配"):"待核对"}</span></article>)}</div>:<p className={s.muted}>当前方案未关联店铺或额外资源。</p>}
    <h3>评估历史</h3>{history.length?<div className={s.history}>{history.map(entry=><article key={entry.version}><div><strong>V{entry.version}</strong><span data-result={entry.outcome==="passed"?"clear":"blocked"}>{entry.outcome==="passed"?"通过":"待处理"}</span></div><small>{new Date(entry.checkedAt).toLocaleString("zh-CN")}</small>{entry.issues.map(issue=><p key={issue.key}>{issue.title}</p>)}</article>)}</div>:<p className={s.muted}>首次评估结果尚未保存。</p>}
   </aside>
   <section className={s.results}><div className={s.sectionHead}><h3>{planLabel}</h3><span>{plan.length} 项</span></div>
   {plan.length?<div className={s.plan}>{plan.map((item,index)=><article key={index}><b>{String(index+1).padStart(2,"0")}</b><div><strong>{item.title||"未填写名称"}</strong>{item.detail&&<p>{item.detail}</p>}</div><span>{item.status||"待执行"}</span></article>)}</div>:<div className={s.empty}>尚未形成执行方案，请先完善规划。</div>}
   <div className={s.sectionHead}><h3>评估结果与处理建议</h3><span>{userIssues.length} 项待处理{systemIssues.length?" · "+systemIssues.length+" 项系统限制":""}</span></div>
   <div className={s.conditions}><div><small>演示资料与方案核查</small><strong data-result={reviewBlocked?"blocked":"clear"}>{reviewBlocked?"存在待核对事项":"当前资料检查未发现阻断"}</strong><p>仅检查当前演示记录、引用及方案，不代表模拟任务已执行。</p></div><div><small>正式执行条件</small><strong data-result={systemIssues.length?"blocked":undefined}>{systemIssues.length?"服务尚未接入":"仍需正式授权及执行验证"}</strong><p>不以演示状态替代正式模型、工具或平台操作。</p></div></div>
   {userIssues.map(issue=><article key={issue.key} className={s.issue}><small>{labels[issue.kind]}</small><strong>{issue.title}</strong><p>{issue.detail}</p><div className={s.actions}>{renderActions(issue)}</div></article>)}
   {systemIssues.map(issue=><article key={issue.key} className={s.issue}><small>系统能力限制 · 无需用户处理</small><strong>{issue.title}</strong><p>正式模型、工具或调度执行服务尚未接入。当前可以查看并核对演示方案，但不能确认正式执行；修改项目方案无法解除这一限制。</p></article>)}
   {!issues.length&&<div className={s.empty}>当前检查未发现阻断问题，请重新评估并保存检查结果。</div>}
   <p className={s.note}>原记录、历史结果及已完成步骤保持不变。评估通过后仍需确认执行方案。</p>
   </section>
  </div>
 </div>
}
