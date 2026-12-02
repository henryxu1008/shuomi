"use client";
import type {ExecutionStepRecord,TaskWithExecutionSteps} from "./task-execution-steps";
import {activeTaskStep,stepProgress,taskExecutionSteps} from "./task-execution-steps";
import styles from "./task-execution-steps.module.css";

const labels:Record<ExecutionStepRecord["state"],string>={
 pending:"待确认",revision:"待修改",scheduled:"待执行",running:"进行中",completed:"已完成",errors:"异常"
};
export function TaskExecutionSteps({task,onAction,compact=false}:{task:TaskWithExecutionSteps;onAction?:(step:ExecutionStepRecord)=>void;compact?:boolean}){
 const steps=taskExecutionSteps(task),progress=stepProgress(steps),active=activeTaskStep(steps);
 return <section className={styles.root} data-task-steps={task.id} data-compact={compact?"true":undefined} aria-label="任务执行步骤">
  <header className={styles.header}><strong>任务执行步骤</strong><small>{progress.completed}/{progress.total} 步完成</small></header>
  <div className={styles.steps}>{steps.map((step,index)=>{
   const current=active?.id===step.id,missingSource=Boolean(step.sourceRequired&&!step.sourceId),mayAct=current&&!missingSource&&["pending","revision","errors"].includes(step.state);
   return <article key={step.id} className={styles.step} data-step-id={step.id} data-step-state={step.state}>
    <span className={styles.sequence}>{String(index+1).padStart(2,"0")}</span>
    <div className={styles.details}><div className={styles.stepTitle}><strong>{step.title}</strong><span data-status={step.state}>{missingSource&&current?"待绑定来源":!current&&step.state!=="completed"?"待执行":labels[step.state]}</span></div>
     {step.detail&&<p>{step.detail}</p>}
     {step.sourceId&&<small>业务记录：{step.sourceKind||"待核验"} · {step.sourceId}</small>}
     {step.startedAt&&<small>开始时间：{step.startedAt}</small>}
     {step.completedAt&&<small>完成时间：{step.completedAt}</small>}
     {step.result&&<p className={styles.result}>执行记录：{step.result}</p>}
     {step.logs?.length?<div className={styles.logs}>{step.logs.map((log,i)=><small key={i}>{log.at} · {log.event}</small>)}</div>:null}
     {mayAct&&onAction?<button type="button" onClick={()=>onAction(step)}>{step.state==="errors"?"去处理":step.state==="revision"?"去修改":"去确认"}</button>:null}
    </div>
   </article>
  })}</div>
  {!task.executionSteps?.length&&<small className={styles.legacy}>旧任务尚未保存独立步骤记录，按原任务生成单步展示；不会虚构步骤或执行日志。</small>}
 </section>;
}
