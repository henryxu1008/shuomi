"use client";
import type {ReactNode} from "react";
import {evaluationVersion,type EvaluationJournalOwner} from "./evaluation-journal";
import type {EvaluationIssue} from "./task-evaluation-gate";
import {inspectExecutionRequest,type ExecutionResource,type ExecutionStore} from "./task-execution-preflight";
import s from "./evaluation-detail-panel.module.css";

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
 const passed=Boolean(owner.evaluationAwaitingConfirmation&&!owner.evaluationRequired&&!issues.length&&history[0]?.outcome==="passed");
 const conclusion=passed?"当前方案及关联资源已通过检查，可以确认执行方案。":reviewBlocked?"当前方案还有需要核对的事项，处理后请重新评估。":systemIssues.length?"当前方案及关联资源未发现缺失，暂时无法正式执行，原因是系统尚未接入执行服务。":"当前方案及关联资源检查无问题，可以完成评估并确认执行方案。";
 const goalLabel=planLabel==="项目任务分解"?"项目目标":"任务目标";
 const problemCount=userIssues.length;
 const isProject=planLabel==="项目任务分解";
 const next=passed?"请确认执行方案，确认前不会启动或恢复任务。":reviewBlocked?"处理待核对事项，然后重新评估。":systemIssues.length?"待系统接入 AI 执行服务后，重新评估并确认方案；现在无需补充资料。":"点击重新评估，通过后确认执行方案。";
 const historyPanel=<details className={s.historyDisclosure}><summary>评估历史{version?" · V"+version:""}{owner.evaluationCheckedAt&&<small>{new Date(owner.evaluationCheckedAt).toLocaleString("zh-CN")}</small>}</summary>{history.length?<div className={s.history}>{history.map(entry=><article key={entry.version}><div><strong>V{entry.version}</strong><span data-result={entry.outcome==="passed"?"clear":"blocked"}>{entry.outcome==="passed"?"通过":"未通过"}</span></div><small>{new Date(entry.checkedAt).toLocaleString("zh-CN")}</small>{entry.issues.map(issue=><p key={issue.key}>{issue.kind==="executor"?"旧版环境检查限制（已不影响当前演示）":issue.title}</p>)}</article>)}</div>:<p className={s.muted}>首次评估结果尚未保存。</p>}</details>;
 return <div className={s.body} data-evaluation-detail="true" data-evaluation-layout={isProject?"three":"two"}>
  <section className={s.conclusion} aria-label="评估结论"><div className={s.sectionHead}><h3>评估结论</h3><strong className={s.status} data-result={passed?"clear":"blocked"}>{passed?"评估通过":"评估中"}{version?" · V"+version:""}</strong></div><p>{conclusion}</p>{systemIssues.length>0&&<small>{reviewBlocked?"此外，系统尚未接入执行服务，此项无需用户处理。":"系统能力限制 · 无需用户处理"}</small>}</section>
  <div className={s.columns}>
   <aside className={s.sidebar}><section className={s.goal}><h3>{goalLabel}</h3>{planLabel==="任务执行步骤"&&<strong className={s.taskName}>{name}</strong>}<p>{goal||"尚未填写业务目标"}</p>{scope&&<small className={s.muted}>业务范围：{scope}</small>}</section>
    <section className={s.resourceSection}><h3>关联资源</h3>{refRows.length?<div className={s.references}>{refRows.map(ref=><article key={ref.kind+":"+ref.id}><div><small>{ref.kindLabel}{ref.version?" · "+ref.version:""}</small><strong>{ref.label}</strong></div><span data-result={ref.ready?"clear":"blocked"}>{ref.ready?"已关联":"待核对"}</span></article>)}</div>:<p className={s.muted}>当前方案未关联额外资源。</p>}</section>
   </aside>
   <section className={s.planColumn}><div className={s.sectionHead}><h3>{planLabel}</h3><span>{plan.length} 项</span></div>
   {plan.length?<div className={s.plan}>{plan.map((item,index)=><article key={index}><b>{String(index+1).padStart(2,"0")}</b><div><strong>{item.title||"未填写名称"}</strong>{item.detail&&<p>{item.detail}</p>}</div></article>)}</div>:<div className={s.empty}>尚未形成执行方案，请先完善规划。</div>}
   </section>
   <section className={s.results}><div className={s.sectionHead}><h3>需要处理的问题</h3><span>{problemCount} 项</span></div>
   {userIssues.map(issue=><article key={issue.key} className={s.issue}><strong>{issue.title}</strong><p>{issue.detail}</p><div className={s.actions}>{renderActions(issue)}</div></article>)}
   {!problemCount&&<div className={s.empty}><strong data-result={reviewBlocked?"blocked":"clear"}>{!passed&&reviewBlocked?"当前资料仍需核对":"无需用户处理"}</strong><p>{!passed&&reviewBlocked?"请核对项目目标、执行方案及关联资源后重新评估。":"当前资料及引用资源未发现缺失。"}</p></div>}
   {isProject&&<><section className={s.next}><h3>下一步安排</h3><p>{next}</p></section>{historyPanel}</>}
   </section>
  </div>
  {!isProject&&historyPanel}
 </div>
}
