/** Pure project task ordering; no business data writes or UI dependencies. */
export function orderedProjectTasks<T extends {sequence?:number;state:string;sourceKind?:string}>(tasks:readonly T[]):T[]{
 return tasks.map((task,index)=>({task,index})).sort((a,b)=>
  (a.task.sequence??a.index)-(b.task.sequence??b.index)||a.index-b.index).map(x=>x.task);
}
export function isFiniteExecutionTask(task:{state:string;sourceKind?:string}){
 return task.state!=="scheduled"&&task.sourceKind!=="goal"&&task.sourceKind!=="analysis";
}
export function firstIncompleteTaskIndex<T extends {state:string;sourceKind?:string}>(tasks:readonly T[]):number{
 return tasks.findIndex(task=>isFiniteExecutionTask(task)&&task.state!=="completed");
}
