"use client";
import type {ExecutionStepRecord,TaskWithExecutionSteps} from "./task-execution-steps";
import {activeTaskStep,stepProgress,taskExecutionSteps} from "./task-execution-steps";
import styles from "./task-execution-steps.module.css";

const labels:Record<ExecutionStepRecord["state"],string>={
 pending:"待确认",revision:"待确认",scheduled:"待执行",running:"进行中",completed:"已完成",errors:"异常"
};
export function TaskExecutionSteps({task,onAction,compact=false,hideLogs=false}:{task:TaskWithExecutionSteps;onAction?:(step:ExecutionStepRecord)=>void;compact?:boolean;hideLogs?:boolean}){
 const steps=taskExecutionSteps(task),progress=stepProgress(steps),active=activeTaskStep(steps);
 const sourceNames:Record<string,string>={listing:"商品刊登",order:"订单履约",goal:"经营目标",analysis:"经营分析",inventory:"库存管理",store:"店铺",podPrint:"印花审核"};
 return <section className={styles.root} data-task-steps={task.id} data-compact={compact?"true":undefined} aria-label="任务执行步骤">
  <header className={styles.header}><strong>任务执行步骤</strong><small>{progress.completed}/{progress.total} 步完成</small></header>
  <div className={styles.steps}>{steps.map((step,index)=>{
   const current=active?.id===step.id,missingSource=Boolean(step.sourceRequired&&!step.sourceId),mayAct=current&&!missingSource&&["pending","revision","errors"].includes(step.state);
   const sourceLabel=sourceNames[step.sourceKind??""];
   const title=step.title==="核验并跟踪原业务记录"&&sourceLabel?"核验并跟踪"+sourceLabel+(step.sourceKind==="order"?"状态":"记录"):step.title;
   const detail=step.detail?.trim(),result=step.result?.trim()||(current&&steps.length===1?task.result?.trim():undefined);
   const future=!current&&step.state!=="completed";
   return <article key={step.id} className={styles.step} data-step-id={step.id} data-step-state={step.state} data-current={current?"true":"false"} data-future={future?"true":"false"}>
    <span className={styles.sequence}>{String(index+1).padStart(2,"0")}</span>
    <div className={styles.details}><div className={styles.stepTitle}><strong>{title}</strong><span data-status={step.state}>{missingSource&&current?"待绑定来源":!current&&step.state!=="completed"?"待执行":labels[step.state]}</span></div>
     {detail&&detail!==result&&!future&&step.state!=="completed"&&<div className={styles.contentBlock}><strong>执行内容</strong><p>{detail}</p></div>}
     {result&&!future&&<div className={styles.result}><strong>{step.state==="completed"?"执行结果":"当前业务记录"}</strong><p>{result}</p></div>}
     {current&&<div className={styles.contentBlock}><strong>当前进展</strong><p>{missingSource?"需要核对关联业务记录":step.state==="errors"?"等待处理异常":step.state==="pending"||step.state==="revision"?"等待确认当前事项":step.state==="running"?(result?"持续核对当前业务记录":"正在执行，暂无已保存的结果"):"等待执行"}</p></div>}
     {!hideLogs&&!future&&step.sourceId&&<small>业务记录：{sourceLabel||"待核验"} · {step.sourceId}</small>}
     {!hideLogs&&!future&&step.startedAt&&<small>开始时间：{step.startedAt}</small>}
     {!hideLogs&&!future&&step.completedAt&&<small>完成时间：{step.completedAt}</small>}
     {!hideLogs&&!future&&step.logs?.length?<div className={styles.logs}>{step.logs.map((log,i)=><small key={i}>{log.at} · {log.event}</small>)}</div>:null}
     {mayAct&&onAction?<button type="button" onClick={()=>onAction(step)}>{step.state==="errors"?"去处理":"去确认"}</button>:null}
    </div>
   </article>
  })}</div>
  
 </section>;
}
