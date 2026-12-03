"use client";
import type {ExecutionStepRecord,TaskWithExecutionSteps} from "./task-execution-steps";
import {activeTaskStep,stepProgress,taskExecutionSteps} from "./task-execution-steps";
import styles from "./task-execution-steps.module.css";

const labels:Record<ExecutionStepRecord["state"],string>={
 pending:"待确认",revision:"待确认",scheduled:"待执行",running:"进行中",completed:"已完成",errors:"异常"
};
export function TaskExecutionSteps({task,onAction,compact=false,hideLogs=false}:{task:TaskWithExecutionSteps;onAction?:(step:ExecutionStepRecord)=>void;compact?:boolean;hideLogs?:boolean}){
 const steps=taskExecutionSteps(task),progress=stepProgress(steps),active=activeTaskStep(steps);
 return <section className={styles.root} data-task-steps={task.id} data-compact={compact?"true":undefined} aria-label="任务执行步骤">
  <header className={styles.header}><strong>任务执行步骤</strong><small>{progress.completed}/{progress.total} 步完成</small></header>
  <div className={styles.steps}>{steps.map((step,index)=>{
   const current=active?.id===step.id,missingSource=Boolean(step.sourceRequired&&!step.sourceId),mayAct=current&&!missingSource&&["pending","revision","errors"].includes(step.state);
   return <article key={step.id} className={styles.step} data-step-id={step.id} data-step-state={step.state}>
    <span className={styles.sequence}>{String(index+1).padStart(2,"0")}</span>
    <div className={styles.details}><div className={styles.stepTitle}><strong>{step.title}</strong><span data-status={step.state}>{missingSource&&current?"待绑定来源":!current&&step.state!=="completed"?"待执行":labels[step.state]}</span></div>
     {step.detail&&<p>{step.detail}</p>}
     {step.sourceId&&<small>业务记录：{({listing:"商品刊登",order:"订单履约",goal:"经营目标",analysis:"经营分析",inventory:"库存管理",store:"店铺",podPrint:"印花审核"} as Record<string,string>)[step.sourceKind??""]||"待核验"} · {step.sourceId}</small>}
     {step.startedAt&&<small>开始时间：{step.startedAt}</small>}
     {step.completedAt&&<small>完成时间：{step.completedAt}</small>}
     {step.result&&<p className={styles.result}>执行记录：{step.result}</p>}
     {!hideLogs&&step.logs?.length?<div className={styles.logs}>{step.logs.map((log,i)=><small key={i}>{log.at} · {log.event}</small>)}</div>:null}
     {mayAct&&onAction?<button type="button" onClick={()=>onAction(step)}>{step.state==="errors"?"去处理":"去确认"}</button>:null}
    </div>
   </article>
  })}</div>
  {!task.executionSteps?.length&&<small className={styles.legacy}>当前任务仅有一项已记录的执行事项。</small>}
 </section>;
}
