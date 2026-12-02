/** Pure project task ordering; no business data writes or UI dependencies. */
export function orderedProjectTasks<T extends {sequence?:number;state:string;sourceKind?:string;planId?:string}>(tasks:readonly T[]):T[]{
 return tasks.map((task,index)=>({task,index})).sort((a,b)=>
  (a.task.sequence??a.index)-(b.task.sequence??b.index)||a.index-b.index).map(x=>x.task);
}
export function isFiniteExecutionTask(task:{state:string;sourceKind?:string;planId?:string;sequence?:number}){
 return task.state!=="scheduled"&&!task.planId&&!(task.sequence===undefined&&(task.sourceKind==="goal"||task.sourceKind==="analysis"));
}
export function firstIncompleteTaskIndex<T extends {state:string;sourceKind?:string;planId?:string;evaluationRequired?:boolean;evaluationAwaitingConfirmation?:boolean}>(tasks:readonly T[]):number{
 return tasks.findIndex(task=>isFiniteExecutionTask(task)&&(task.state!=="completed"||task.evaluationRequired||task.evaluationAwaitingConfirmation));
}

/** One predictable task-position label instead of free-form milestone names. */
export function projectTaskPositionLabel(
 tasks:readonly {sequence?:number;state:string;sourceKind?:string;planId?:string;evaluationRequired?:boolean;evaluationAwaitingConfirmation?:boolean}[],
 started:boolean,
 plannedSteps:number,
 archived=false
):string{
 const executable=orderedProjectTasks(tasks.filter(isFiniteExecutionTask));
 const total=executable.length||plannedSteps;
 if(!total)return archived?"已归档":"尚未规划任务";
 if(!started)return "待启动任务一";
 if(executable.length&&executable.every(task=>task.state==="completed"&&!task.evaluationRequired&&!task.evaluationAwaitingConfirmation))return "全部任务已完成";
 const current=firstIncompleteTaskIndex(executable);
 const index=current>=0?current:0;
 const number=["一","二","三","四","五","六","七","八","九","十"][index]??String(index+1);
 return "正在执行任务"+number;
}

/** Preserve the actual source status, but only count the uninterrupted completed
 * prefix as project progress. A later source result is evidence, not permission
 * to skip an earlier step or a new evaluation. */
export function projectSequentialProgress<T extends {id:string;sequence?:number;state:string;sourceKind?:string;planId?:string;evaluationRequired?:boolean;evaluationAwaitingConfirmation?:boolean}>(tasks:readonly T[]){
 const ordered=orderedProjectTasks(tasks.filter(isFiniteExecutionTask));
 const first=ordered.findIndex(t=>t.state!=="completed"||t.evaluationRequired||t.evaluationAwaitingConfirmation);
 const completed=first<0?ordered.length:first;
 return {ordered,completed,current:ordered[completed],blockedIds:new Set(ordered.slice(completed+1).map(t=>t.id))};
}
